import {
  BadRequestException, Body, Controller, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query, Res, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import type { Response } from 'express';
import { createHash } from 'node:crypto';
import { AbsenceType, OccurrenceOrigin, Prisma, ReviewStatus } from '../../generated/prisma/client';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { PaginationQueryDto, paginate, skipTake } from '../../common/http/pagination';
import { eachDay, isoDate, todayIn } from '../../common/time/tz';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { loadScheduleContext, recalculateRange, resolvePlanned } from '../attendance/recalc';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_FILE = 5 * 1024 * 1024;
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png'];

class OccurrenceQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ReviewStatus }) @IsOptional() @IsEnum(ReviewStatus) status?: ReviewStatus;
  @ApiPropertyOptional({ enum: AbsenceType }) @IsOptional() @IsEnum(AbsenceType) type?: AbsenceType;
  @ApiPropertyOptional({ enum: OccurrenceOrigin }) @IsOptional() @IsEnum(OccurrenceOrigin) origin?: OccurrenceOrigin;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) from?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) to?: string;
}

class CreateOccurrenceDto {
  @ApiProperty() @IsUUID('all', { message: 'Selecione o colaborador.' }) employeeId: string;
  @ApiProperty({ enum: AbsenceType }) @IsEnum(AbsenceType, { message: 'Tipo inválido.' }) type: AbsenceType;
  @ApiProperty() @Matches(DATE, { message: 'Data inicial inválida.' }) startDate: string;
  @ApiProperty() @Matches(DATE, { message: 'Data final inválida.' }) endDate: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(1440) minutes?: number;
  @ApiProperty() @IsString() @MinLength(5, { message: 'Descreva a ocorrência (mín. 5 caracteres).' }) @MaxLength(2000) description: string;
}

class JustificationDto {
  @ApiProperty() @IsString() @MinLength(5, { message: 'Escreva a justificativa (mín. 5 caracteres).' }) @MaxLength(4000) text: string;
}

class ReviewDto {
  @ApiProperty({ enum: ['IN_REVIEW', 'APPROVED', 'REJECTED'] }) @IsIn(['IN_REVIEW', 'APPROVED', 'REJECTED']) decision: 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
  @ApiPropertyOptional({ enum: AbsenceType, description: 'Classificação final (ex.: falta justificada/injustificada)' }) @IsOptional() @IsEnum(AbsenceType) finalType?: AbsenceType;
  @ApiPropertyOptional({ description: 'Abonar os minutos no cálculo (somente aprovação)' }) @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() allowance?: boolean;
  @ApiProperty() @IsString() @MinLength(3, { message: 'Registre o parecer.' }) @MaxLength(2000) notes: string;
}

const include = {
  employee: { select: { id: true, fullName: true, registration: true, department: { select: { name: true } } } },
  justifications: { select: { id: true, text: true, attachmentName: true, attachmentMime: true, attachmentSize: true, createdById: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.AbsenceInclude;

@Injectable()
export class OccurrencesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private present<T extends { startDate: Date; endDate: Date }>(o: T) {
    return { ...o, startDate: isoDate(o.startDate), endDate: isoDate(o.endDate) };
  }

  async list(actor: AuthUser, q: OccurrenceQueryDto) {
    const where: Prisma.AbsenceWhereInput = {
      companyId: actor.companyId,
      ...(q.status ? { status: q.status } : {}),
      ...(q.type ? { type: q.type } : {}),
      ...(q.origin ? { origin: q.origin } : {}),
      ...(q.employeeId ? { employeeId: q.employeeId } : {}),
      ...(q.departmentId ? { employee: { departmentId: q.departmentId } } : {}),
      ...(q.from || q.to ? { startDate: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
    };
    const [rows, total, counts] = await this.prisma.$transaction([
      this.prisma.absence.findMany({ where, include, orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }], ...skipTake(q.page, q.pageSize) }),
      this.prisma.absence.count({ where }),
      this.prisma.absence.groupBy({ by: ['status'], where: { companyId: actor.companyId }, _count: true, orderBy: { status: 'asc' } }),
    ]);
    return { ...paginate(rows.map((r) => this.present(r)), total, q.page, q.pageSize), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) };
  }

  async get(actor: AuthUser, id: string) {
    const o = await this.prisma.absence.findFirst({ where: { id, companyId: actor.companyId }, include });
    if (!o) throw new NotFoundException('Ocorrência não encontrada.');
    const ids = [o.createdById, o.reviewedById, ...o.justifications.map((j) => j.createdById)].filter(Boolean) as string[];
    const users = await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
    const name = (uid: string | null) => users.find((u) => u.id === uid)?.name ?? null;
    return { ...this.present(o), createdBy: name(o.createdById), reviewedBy: name(o.reviewedById), justifications: o.justifications.map((j) => ({ ...j, createdBy: name(j.createdById) })) };
  }

  async create(actor: AuthUser, dto: CreateOccurrenceDto, ctx: RequestContext) {
    if (dto.endDate < dto.startDate) throw new BadRequestException('A data final deve ser igual ou posterior à inicial.');
    const emp = await this.prisma.employee.findFirst({ where: { id: dto.employeeId, companyId: actor.companyId } });
    if (!emp) throw new NotFoundException('Colaborador não encontrado.');
    const o = await this.prisma.$transaction(async (tx) => {
      const o = await tx.absence.create({
        data: { companyId: actor.companyId, employeeId: emp.id, type: dto.type, origin: 'MANUAL', startDate: new Date(dto.startDate), endDate: new Date(dto.endDate), minutes: dto.minutes, description: dto.description, createdById: actor.id },
      });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.CREATE, entity: 'occurrence', entityId: o.id, after: o, context: ctx }, tx);
      return o;
    });
    return this.get(actor, o.id);
  }

  async addJustification(actor: AuthUser, id: string, dto: JustificationDto, file: Express.Multer.File | undefined, ctx: RequestContext) {
    const o = await this.get(actor, id);
    if (o.status === 'APPROVED' || o.status === 'REJECTED') throw new BadRequestException('Ocorrência já analisada.');
    if (file) {
      if (file.size > MAX_FILE) throw new BadRequestException('Arquivo maior que 5 MB.');
      if (!ALLOWED_MIME.includes(file.mimetype)) throw new BadRequestException('Formato não permitido. Envie PDF, JPG ou PNG.');
      const sig = file.buffer.subarray(0, 4).toString('hex');
      const okSig = (file.mimetype === 'application/pdf' && sig === '25504446') || (file.mimetype === 'image/png' && sig === '89504e47') || (file.mimetype === 'image/jpeg' && sig.startsWith('ffd8ff'));
      if (!okSig) throw new BadRequestException('O conteúdo do arquivo não corresponde ao formato informado.');
    }
    const j = await this.prisma.$transaction(async (tx) => {
      const j = await tx.justification.create({
        data: {
          absenceId: id,
          text: dto.text,
          createdById: actor.id,
          ...(file
            ? {
                attachmentName: file.originalname.replace(/[^\w.\- À-ú]/g, '_').slice(0, 200),
                attachmentMime: file.mimetype,
                attachmentSize: file.size,
                attachmentSha256: createHash('sha256').update(file.buffer).digest('hex'),
                attachmentData: new Uint8Array(file.buffer),
              }
            : {}),
        },
        select: { id: true, attachmentName: true, attachmentSha256: true },
      });
      if (o.status === 'PENDING') await tx.absence.update({ where: { id }, data: { status: 'IN_REVIEW' } });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.JUSTIFICATION, entity: 'occurrence', entityId: id, after: { text: dto.text, attachment: j.attachmentName, sha256: j.attachmentSha256 }, context: ctx }, tx);
      return j;
    });
    return j;
  }

  /** Anexos: somente via API autenticada com permissão específica; todo acesso é auditado. */
  async attachment(actor: AuthUser, id: string, jid: string, res: Response, ctx: RequestContext) {
    const j = await this.prisma.justification.findFirst({ where: { id: jid, absenceId: id, absence: { companyId: actor.companyId } } });
    if (!j?.attachmentData) throw new NotFoundException('Anexo não encontrado.');
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: 'DOCUMENT_ACCESS', entity: 'justification', entityId: jid, after: { file: j.attachmentName }, context: ctx });
    res.setHeader('Content-Type', j.attachmentMime ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(j.attachmentName ?? 'anexo')}`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(Buffer.from(j.attachmentData));
  }

  async review(actor: AuthUser, id: string, dto: ReviewDto, ctx: RequestContext) {
    const o = await this.prisma.absence.findFirst({ where: { id, companyId: actor.companyId } });
    if (!o) throw new NotFoundException('Ocorrência não encontrada.');
    if (o.status === 'APPROVED' || o.status === 'REJECTED') throw new BadRequestException('Ocorrência já analisada.');
    if (dto.decision === 'APPROVED' && o.type === 'ABSENCE' && !dto.finalType)
      throw new BadRequestException({ message: 'Classifique a falta (justificada, injustificada, atestado ou folga) antes de aprovar.', code: 'CLASSIFICATION_REQUIRED' });
    if (dto.allowance && dto.decision !== 'APPROVED') throw new BadRequestException('Abono só pode ser concedido na aprovação.');
    if (dto.allowance && dto.finalType === 'UNJUSTIFIED_ABSENCE') throw new BadRequestException('Falta injustificada não pode ser abonada.');
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } })).timezone;
    const days = eachDay(isoDate(o.startDate), isoDate(o.endDate)).filter((d) => d <= todayIn(tz));
    await this.prisma.$transaction(async (tx) => {
      const after = await tx.absence.update({
        where: { id },
        data: {
          status: dto.decision,
          type: dto.finalType ?? o.type,
          reviewNotes: dto.notes,
          ...(dto.decision === 'IN_REVIEW' ? {} : { reviewedById: actor.id, reviewedAt: new Date() }),
        },
      });
      if (dto.allowance && dto.decision === 'APPROVED') {
        const ctxSched = await loadScheduleContext(tx, [o.employeeId]);
        for (const d of days) {
          const expected = resolvePlanned(ctxSched.get(o.employeeId), d)?.planned.expectedMinutes ?? 0;
          const minutes = days.length === 1 && o.minutes ? Math.min(o.minutes, expected || o.minutes) : expected;
          if (minutes > 0)
            await tx.attendanceAdjustment.create({
              data: { companyId: actor.companyId, employeeId: o.employeeId, date: new Date(d), type: 'ALLOWANCE', minutes, reason: `Abono da ocorrência aprovada: ${dto.notes}`.slice(0, 500), status: 'APPROVED', createdById: actor.id, reviewedById: actor.id, reviewedAt: new Date() },
            });
        }
      }
      await this.audit.record(
        { companyId: actor.companyId, userId: actor.id, action: dto.decision === 'APPROVED' ? AuditAction.APPROVE : dto.decision === 'REJECTED' ? AuditAction.REJECT : AuditAction.UPDATE, entity: 'occurrence', entityId: id, before: o, after, justification: dto.notes, context: ctx },
        tx,
      );
    });
    if (dto.allowance && days.length) await recalculateRange(this.prisma, actor.companyId, [o.employeeId], days[0], days[days.length - 1]);
    return this.get(actor, id);
  }
}

@ApiTags('Faltas e atrasos')
@ApiBearerAuth()
@Controller('occurrences')
export class OccurrencesController {
  constructor(private readonly svc: OccurrencesService) {}

  @Get() @RequirePermissions(PERMISSIONS.ABSENCES_READ) @ApiOperation({ summary: 'Ocorrências (filtros e contagem por status)' })
  list(@CurrentUser() u: AuthUser, @Query() q: OccurrenceQueryDto) { return this.svc.list(u, q); }

  @Get(':id') @RequirePermissions(PERMISSIONS.ABSENCES_READ) @ApiOperation({ summary: 'Detalhe com justificativas' })
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }

  @Post() @RequirePermissions(PERMISSIONS.ABSENCES_WRITE) @ApiOperation({ summary: 'Registrar ocorrência (ex.: atestado, folga autorizada)' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateOccurrenceDto, @ReqContext() c: RequestContext) { return this.svc.create(u, dto, c); }

  @Post(':id/justifications')
  @RequirePermissions(PERMISSIONS.ABSENCES_WRITE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Adicionar justificativa (anexo opcional: PDF, JPG ou PNG até 5 MB)' })
  justify(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: JustificationDto, @UploadedFile() file: Express.Multer.File | undefined, @ReqContext() c: RequestContext) {
    return this.svc.addJustification(u, id, dto, file, c);
  }

  @Get(':id/justifications/:jid/attachment') @RequirePermissions(PERMISSIONS.DOCUMENTS_READ) @ApiOperation({ summary: 'Baixar anexo (acesso auditado)' })
  attachment(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('jid', ParseUUIDPipe) jid: string, @Res() res: Response, @ReqContext() c: RequestContext) {
    return this.svc.attachment(u, id, jid, res, c);
  }

  @Post(':id/review') @HttpCode(200) @RequirePermissions(PERMISSIONS.ABSENCES_REVIEW) @ApiOperation({ summary: 'Analisar, aprovar ou rejeitar (com classificação e abono opcional)' })
  review(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto, @ReqContext() c: RequestContext) { return this.svc.review(u, id, dto, c); }
}

@Module({ controllers: [OccurrencesController], providers: [OccurrencesService] })
export class OccurrencesModule {}
