import { BadRequestException, Body, Controller, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { createHash } from 'node:crypto';
import { ImportItemStatus, Prisma } from '../../generated/prisma/client';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { PaginationQueryDto, paginate, skipTake } from '../../common/http/pagination';
import { fromLocal, todayIn } from '../../common/time/tz';
import { normalizeCpf } from '../../common/validation/cpf';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { dedupKeyFor, ingestPunch } from '../attendance/ingest';
import { recalculateRange } from '../attendance/recalc';
import { MAX_ROWS, parseDateTime, parseDelimited, parseXlsx } from './parse';

const MAX_FILE = 5 * 1024 * 1024;

class MappingDto {
  @ApiProperty({ description: 'Coluna que identifica o colaborador' }) @IsString() @MaxLength(200) employeeColumn: string;
  @ApiProperty({ enum: ['EXTERNAL_ID', 'REGISTRATION', 'CPF'] }) @IsIn(['EXTERNAL_ID', 'REGISTRATION', 'CPF']) employeeKey: 'EXTERNAL_ID' | 'REGISTRATION' | 'CPF';
  @ApiProperty({ description: 'Coluna da data (ou data e hora juntas)' }) @IsString() @MaxLength(200) dateColumn: string;
  @ApiPropertyOptional({ description: 'Coluna da hora (vazia quando data e hora estão juntas)' }) @IsOptional() @IsString() @MaxLength(200) timeColumn?: string;
  @ApiProperty({ enum: ['DMY', 'YMD'] }) @IsIn(['DMY', 'YMD']) dateFormat: 'DMY' | 'YMD';
  @ApiPropertyOptional({ description: 'Equipamento de origem (opcional)' }) @IsOptional() @IsUUID() deviceId?: string;
}
class ItemsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ImportItemStatus }) @IsOptional() @IsEnum(ImportItemStatus) status?: ImportItemStatus;
}

/** Sugere o mapeamento pelos nomes das colunas. */
function suggest(headers: string[]) {
  const find = (re: RegExp) => headers.find((h) => re.test(h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')));
  const emp = find(/employee ?no|id ?(externo|hikvision|funcionario)|cracha|^id$/) ?? find(/matricula|registro/) ?? find(/cpf/);
  const key = emp && /cpf/i.test(emp) ? 'CPF' : emp && /matr|regist/i.test(emp) ? 'REGISTRATION' : 'EXTERNAL_ID';
  return { employeeColumn: emp ?? null, employeeKey: key, dateColumn: find(/data|date|dia/) ?? null, timeColumn: find(/hora|time/) ?? null, dateFormat: 'DMY' };
}

@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly notifications: NotificationsService) {}

  async list(actor: AuthUser, q: PaginationQueryDto) {
    const where = { companyId: actor.companyId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.import.findMany({ where, orderBy: { createdAt: 'desc' }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.import.count({ where }),
    ]);
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.createdById) } }, select: { id: true, name: true } });
    return paginate(rows.map((r) => ({ ...r, columnMapping: undefined, responsible: users.find((u) => u.id === r.createdById)?.name ?? null })), total, q.page, q.pageSize);
  }

  async get(actor: AuthUser, id: string) {
    const imp = await this.prisma.import.findFirst({ where: { id, companyId: actor.companyId } });
    if (!imp) throw new NotFoundException('Importação não encontrada.');
    const first = await this.prisma.importItem.findMany({ where: { importId: id }, orderBy: { rowNumber: 'asc' }, take: 10 });
    const headers = first.length ? Object.keys(first[0].rawData as object) : [];
    const counts = await this.prisma.importItem.groupBy({ by: ['status'], where: { importId: id }, _count: true });
    return { ...imp, headers, sample: first.map((f) => f.rawData), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])), suggestion: suggest(headers) };
  }

  async items(actor: AuthUser, id: string, q: ItemsQueryDto) {
    await this.get(actor, id);
    const where = { importId: id, ...(q.status ? { status: q.status } : {}) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.importItem.findMany({ where, orderBy: { rowNumber: 'asc' }, include: { employee: { select: { fullName: true, registration: true } } }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.importItem.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.pageSize);
  }

  /** Passos 1–2: recebe o arquivo e lê a estrutura (formatos suportados: CSV, TXT delimitado, XLSX). */
  async upload(actor: AuthUser, file: Express.Multer.File | undefined, ctx: RequestContext) {
    if (!file) throw new BadRequestException('Selecione um arquivo.');
    if (file.size > MAX_FILE) throw new BadRequestException('Arquivo maior que 5 MB.');
    const ext = (file.originalname.split('.').pop() ?? '').toLowerCase();
    const type = ext === 'csv' ? 'CSV' : ext === 'txt' ? 'TXT' : ext === 'xlsx' ? 'XLSX' : null;
    if (!type) throw new BadRequestException('Formato não suportado. Use CSV, TXT (texto delimitado por ; , | ou tabulação) ou XLSX.');
    if (type === 'XLSX' && file.buffer.subarray(0, 2).toString('hex') !== '504b') throw new BadRequestException('O arquivo não é uma planilha XLSX válida.');
    let parsed;
    try {
      parsed = type === 'XLSX' ? await parseXlsx(file.buffer) : parseDelimited(file.buffer.toString('utf8'));
    } catch (e) {
      throw new BadRequestException(`Não foi possível ler o arquivo: ${(e as Error).message}`);
    }
    if (!parsed.rows.length) throw new BadRequestException('O arquivo não contém linhas de dados (apenas cabeçalho).');
    if (parsed.rows.length > MAX_ROWS) throw new BadRequestException(`Limite de ${MAX_ROWS} linhas por arquivo.`);
    const sha = createHash('sha256').update(file.buffer).digest('hex');
    const previous = await this.prisma.import.findFirst({ where: { companyId: actor.companyId, fileSha256: sha, status: 'CONFIRMED' } });
    const imp = await this.prisma.$transaction(async (tx) => {
      const imp = await tx.import.create({
        data: { companyId: actor.companyId, fileName: file.originalname.slice(0, 255), fileType: type, fileSha256: sha, totalRows: parsed.rows.length, createdById: actor.id },
      });
      for (let i = 0; i < parsed.rows.length; i += 1000)
        await tx.importItem.createMany({ data: parsed.rows.slice(i, i + 1000).map((r, j) => ({ importId: imp.id, rowNumber: i + j + 2, rawData: r })) });
      return imp;
    }, { timeout: 60_000 });
    return { ...(await this.get(actor, imp.id)), warning: previous ? `Este mesmo arquivo já foi importado em ${previous.createdAt.toISOString().slice(0, 10)}. As duplicidades serão identificadas na validação.` : null };
  }

  /** Passos 3–8: mapeia colunas, valida colaboradores, datas/horas e duplicidades. Nada é importado aqui. */
  async validate(actor: AuthUser, id: string, m: MappingDto, ctx: RequestContext) {
    const imp = await this.prisma.import.findFirst({ where: { id, companyId: actor.companyId } });
    if (!imp) throw new NotFoundException('Importação não encontrada.');
    if (!['UPLOADED', 'MAPPED', 'VALIDATED'].includes(imp.status)) throw new BadRequestException('Importação já concluída ou cancelada.');
    const company = await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } });
    const tz = company.timezone;
    if (m.deviceId && !(await this.prisma.device.count({ where: { id: m.deviceId, companyId: actor.companyId } }))) throw new BadRequestException('Equipamento inválido.');
    const items = await this.prisma.importItem.findMany({ where: { importId: id }, orderBy: { rowNumber: 'asc' } });
    const headers = Object.keys((items[0]?.rawData as object) ?? {});
    for (const col of [m.employeeColumn, m.dateColumn, m.timeColumn].filter(Boolean) as string[])
      if (!headers.includes(col)) throw new BadRequestException(`Coluna "${col}" não existe no arquivo.`);

    const employees = await this.prisma.employee.findMany({ where: { companyId: actor.companyId }, select: { id: true, cpf: true, registration: true, externalDeviceId: true, admissionDate: true, terminationDate: true, fullName: true } });
    const index = new Map<string, (typeof employees)[number]>();
    for (const e of employees) {
      const key = m.employeeKey === 'CPF' ? e.cpf : m.employeeKey === 'REGISTRATION' ? e.registration : e.externalDeviceId;
      if (key) index.set(key.toLowerCase(), e);
    }
    const now = new Date();
    const seen = new Set<string>();
    const updates: { id: string; status: ImportItemStatus; errors: string[]; employeeId: string | null; eventTime: Date | null }[] = [];
    const candidateKeys: string[] = [];
    for (const it of items) {
      const raw = it.rawData as Record<string, string>;
      const errors: string[] = [];
      let keyRaw = (raw[m.employeeColumn] ?? '').trim();
      if (m.employeeKey === 'CPF') keyRaw = normalizeCpf(keyRaw);
      const emp = keyRaw ? index.get(keyRaw.toLowerCase()) : undefined;
      if (!keyRaw) errors.push('Identificação do colaborador vazia.');
      else if (!emp) errors.push(`Colaborador não encontrado (${m.employeeKey === 'CPF' ? 'CPF' : m.employeeKey === 'REGISTRATION' ? 'matrícula' : 'ID externo'} "${keyRaw}").`);
      const dt = parseDateTime(raw[m.dateColumn] ?? '', m.timeColumn ? raw[m.timeColumn] : undefined, m.dateFormat);
      let eventTime: Date | null = null;
      if ('error' in dt) errors.push(dt.error);
      else {
        eventTime = new Date(fromLocal(dt.date, dt.minutes, tz).getTime() + dt.seconds * 1000);
        if (eventTime > now) errors.push('Marcação no futuro.');
        if (emp && dt.date < emp.admissionDate.toISOString().slice(0, 10)) errors.push('Data anterior à admissão do colaborador.');
        if (emp?.terminationDate && dt.date > emp.terminationDate.toISOString().slice(0, 10)) errors.push('Data posterior ao desligamento.');
      }
      let status: ImportItemStatus = errors.length ? 'ERROR' : 'VALID';
      if (status === 'VALID' && emp && eventTime) {
        const k = `${emp.id}:${Math.floor(eventTime.getTime() / 60_000)}`;
        if (seen.has(k)) { status = 'DUPLICATE'; errors.push('Duplicada dentro do próprio arquivo.'); }
        seen.add(k);
        candidateKeys.push(dedupKeyFor({ deviceId: null, externalEventId: null, employeeId: emp.id, externalEmployeeId: null, registration: null, eventTime }));
      }
      updates.push({ id: it.id, status, errors, employeeId: emp?.id ?? null, eventTime });
    }
    // Duplicidade com marcações já existentes (mesmo colaborador, mesmo minuto)
    const valid = updates.filter((u) => u.status === 'VALID');
    if (valid.length) {
      const existing = await this.prisma.timeRecord.findMany({
        where: { companyId: actor.companyId, employeeId: { in: [...new Set(valid.map((v) => v.employeeId!))] }, recordedAt: { gte: new Date(Math.min(...valid.map((v) => v.eventTime!.getTime())) - 60_000), lte: new Date(Math.max(...valid.map((v) => v.eventTime!.getTime())) + 60_000) } },
        select: { employeeId: true, recordedAt: true },
      });
      const ex = new Set(existing.map((e) => `${e.employeeId}:${Math.floor(e.recordedAt.getTime() / 60_000)}`));
      for (const v of valid) if (ex.has(`${v.employeeId}:${Math.floor(v.eventTime!.getTime() / 60_000)}`)) { v.status = 'DUPLICATE'; v.errors.push('Marcação já registrada no sistema.'); }
    }
    await this.prisma.$transaction(async (tx) => {
      for (const u of updates) await tx.importItem.update({ where: { id: u.id }, data: { status: u.status, errors: u.errors, employeeId: u.employeeId, eventTime: u.eventTime } });
      await tx.import.update({
        where: { id },
        data: {
          status: 'VALIDATED',
          deviceId: m.deviceId ?? null,
          columnMapping: { ...m } as Prisma.InputJsonValue,
          errorRows: updates.filter((u) => u.status === 'ERROR').length,
          ignoredRows: updates.filter((u) => u.status === 'DUPLICATE').length,
        },
      });
    }, { timeout: 120_000 });
    return this.get(actor, id);
  }

  /** Passos 9–10: importa SOMENTE os itens válidos e registra o resultado. */
  async confirm(actor: AuthUser, id: string, ctx: RequestContext) {
    const imp = await this.prisma.import.findFirst({ where: { id, companyId: actor.companyId } });
    if (!imp) throw new NotFoundException('Importação não encontrada.');
    if (imp.status !== 'VALIDATED') throw new BadRequestException('Valide o arquivo antes de confirmar.');
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } })).timezone;
    const items = await this.prisma.importItem.findMany({ where: { importId: id, status: 'VALID' } });
    let imported = 0;
    let duplicates = 0;
    const touched = new Map<string, { min: string; max: string }>();
    for (const it of items) {
      const res = await ingestPunch(this.prisma, { companyId: actor.companyId, source: 'IMPORT', importId: id, deviceId: imp.deviceId, employeeId: it.employeeId, eventTime: it.eventTime!, raw: { file: imp.fileName, row: it.rowNumber, data: it.rawData } as Prisma.InputJsonValue }, tz);
      if (res.status === 'INSERTED') {
        imported++;
        await this.prisma.importItem.update({ where: { id: it.id }, data: { status: 'IMPORTED' } });
        const t = touched.get(res.employeeId!) ?? { min: res.referenceDate!, max: res.referenceDate! };
        touched.set(res.employeeId!, { min: res.referenceDate! < t.min ? res.referenceDate! : t.min, max: res.referenceDate! > t.max ? res.referenceDate! : t.max });
      } else {
        duplicates++;
        await this.prisma.importItem.update({ where: { id: it.id }, data: { status: 'DUPLICATE', errors: ['Marcação já registrada (verificado na confirmação).'] } });
      }
    }
    for (const [emp, r] of touched) await recalculateRange(this.prisma, actor.companyId, [emp], r.min, r.max > todayIn(tz) ? todayIn(tz) : r.max);
    const after = await this.prisma.import.update({ where: { id }, data: { status: 'CONFIRMED', confirmedAt: new Date(), importedRows: imported, ignoredRows: imp.ignoredRows + duplicates } });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.IMPORT, entity: 'import', entityId: id, after: { file: imp.fileName, total: imp.totalRows, imported, ignored: after.ignoredRows, errors: imp.errorRows }, context: ctx });
    await this.notifications.notifyByPermission(actor.companyId, 'imports.read', {
      type: 'IMPORT_DONE', severity: imp.errorRows ? 'WARNING' : 'SUCCESS', title: 'Importação concluída',
      message: `${imp.fileName}: ${imported} importada(s), ${after.ignoredRows} ignorada(s), ${imp.errorRows} com erro.`, link: '/importacoes',
    });
    return this.get(actor, id);
  }

  async cancel(actor: AuthUser, id: string) {
    const imp = await this.prisma.import.findFirst({ where: { id, companyId: actor.companyId } });
    if (!imp) throw new NotFoundException('Importação não encontrada.');
    if (imp.status === 'CONFIRMED') throw new BadRequestException('Importação já confirmada não pode ser cancelada.');
    await this.prisma.import.update({ where: { id }, data: { status: 'CANCELLED' } });
    return { success: true };
  }
}

@ApiTags('Importações')
@ApiBearerAuth()
@Controller('imports')
export class ImportsController {
  constructor(private readonly svc: ImportsService) {}

  @Get() @RequirePermissions(PERMISSIONS.IMPORTS_READ) @ApiOperation({ summary: 'Histórico de importações' })
  list(@CurrentUser() u: AuthUser, @Query() q: PaginationQueryDto) { return this.svc.list(u, q); }

  @Get(':id') @RequirePermissions(PERMISSIONS.IMPORTS_READ) @ApiOperation({ summary: 'Importação: estrutura, amostra, contagens e sugestão de mapeamento' })
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }

  @Get(':id/items') @RequirePermissions(PERMISSIONS.IMPORTS_READ) @ApiOperation({ summary: 'Linhas com status e inconsistências' })
  items(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: ItemsQueryDto) { return this.svc.items(u, id, q); }

  @Post('upload') @RequirePermissions(PERMISSIONS.IMPORTS_EXECUTE) @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE, files: 1 } })) @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Enviar arquivo (CSV, TXT delimitado ou XLSX, até 5 MB)' })
  upload(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File | undefined, @ReqContext() c: RequestContext) { return this.svc.upload(u, file, c); }

  @Post(':id/validate') @HttpCode(200) @RequirePermissions(PERMISSIONS.IMPORTS_EXECUTE) @ApiOperation({ summary: 'Mapear colunas e validar (nada é importado)' })
  validate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MappingDto, @ReqContext() c: RequestContext) { return this.svc.validate(u, id, dto, c); }

  @Post(':id/confirm') @HttpCode(200) @RequirePermissions(PERMISSIONS.IMPORTS_EXECUTE) @ApiOperation({ summary: 'Confirmar: importa somente as linhas válidas' })
  confirm(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqContext() c: RequestContext) { return this.svc.confirm(u, id, c); }

  @Post(':id/cancel') @HttpCode(200) @RequirePermissions(PERMISSIONS.IMPORTS_EXECUTE) @ApiOperation({ summary: 'Cancelar importação não confirmada' })
  cancel(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.cancel(u, id); }
}

@Module({ controllers: [ImportsController], providers: [ImportsService] })
export class ImportsModule {}
