import { BadRequestException, Body, Controller, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { Prisma, ReviewStatus } from '../../generated/prisma/client';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { PaginationQueryDto, paginate, skipTake } from '../../common/http/pagination';
import { isoDate, todayIn } from '../../common/time/tz';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

class OvertimeQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ReviewStatus }) @IsOptional() @IsEnum(ReviewStatus) status?: ReviewStatus;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) from?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) to?: string;
}
class OvertimeReviewDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] }) @IsIn(['APPROVED', 'REJECTED']) decision: 'APPROVED' | 'REJECTED';
  @ApiPropertyOptional({ enum: ['PAYROLL', 'TIME_BANK'] }) @ValidateIf((o) => o.decision === 'APPROVED') @IsIn(['PAYROLL', 'TIME_BANK'], { message: 'Defina o destino: pagamento ou banco de horas.' }) destination?: 'PAYROLL' | 'TIME_BANK';
  @ApiPropertyOptional({ description: 'Adicional (%) conforme instrumento aplicável' }) @IsOptional() @IsInt() @Min(0) @Max(300) ratePercent?: number;
  @ApiProperty() @IsString() @MinLength(3, { message: 'Registre o parecer.' }) @MaxLength(1000) notes: string;
}
class BalancesQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
}
class StatementQueryDto {
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) from?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) to?: string;
}
class TransactionDto {
  @ApiProperty() @IsUUID('all', { message: 'Selecione o colaborador.' }) employeeId: string;
  @ApiProperty() @Matches(DATE, { message: 'Data inválida.' }) date: string;
  @ApiProperty({ description: 'Quantidade em minutos (sempre positiva; o tipo define o sinal)' }) @IsInt() @Min(1) @Max(100_000) minutes: number;
  @ApiProperty({ enum: ['CREDIT', 'DEBIT', 'COMPENSATION', 'ADJUSTMENT_CREDIT', 'ADJUSTMENT_DEBIT'] })
  @IsIn(['CREDIT', 'DEBIT', 'COMPENSATION', 'ADJUSTMENT_CREDIT', 'ADJUSTMENT_DEBIT'])
  kind: 'CREDIT' | 'DEBIT' | 'COMPENSATION' | 'ADJUSTMENT_CREDIT' | 'ADJUSTMENT_DEBIT';
  @ApiProperty() @IsString() @MinLength(5, { message: 'Descreva a movimentação (mín. 5 caracteres).' }) @MaxLength(500) description: string;
}
class ReverseDto {
  @ApiProperty() @IsString() @MinLength(5, { message: 'Informe o motivo do estorno.' }) @MaxLength(500) reason: string;
}

@Injectable()
export class TimeBankService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async overtime(actor: AuthUser, q: OvertimeQueryDto) {
    const where: Prisma.OvertimeEntryWhereInput = {
      companyId: actor.companyId,
      ...(q.status ? { status: q.status } : {}),
      ...(q.employeeId ? { employeeId: q.employeeId } : {}),
      ...(q.departmentId ? { employee: { departmentId: q.departmentId } } : {}),
      ...(q.from || q.to ? { date: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
    };
    const [rows, total, sums] = await this.prisma.$transaction([
      this.prisma.overtimeEntry.findMany({ where, include: { employee: { select: { id: true, fullName: true, registration: true } } }, orderBy: { date: 'desc' }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.overtimeEntry.count({ where }),
      this.prisma.overtimeEntry.groupBy({ by: ['status'], where, _sum: { minutes: true }, _count: true, orderBy: { status: 'asc' } }),
    ]);
    return {
      ...paginate(rows.map((r) => ({ ...r, date: isoDate(r.date) })), total, q.page, q.pageSize),
      totals: Object.fromEntries(sums.map((s) => [s.status, { count: s._count, minutes: s._sum?.minutes ?? 0 }])),
    };
  }

  /** Destinação só após análise; banco de horas exige jornada com banco habilitado (instrumento aplicável). */
  async reviewOvertime(actor: AuthUser, id: string, dto: OvertimeReviewDto, ctx: RequestContext) {
    const ot = await this.prisma.overtimeEntry.findFirst({ where: { id, companyId: actor.companyId }, include: { attendanceDay: { include: { scheduleVersion: true } } } });
    if (!ot) throw new NotFoundException('Hora extra não encontrada.');
    if (ot.status !== 'PENDING' && ot.status !== 'IN_REVIEW') throw new BadRequestException('Hora extra já analisada.');
    if (dto.destination === 'TIME_BANK' && !ot.attendanceDay?.scheduleVersion?.timeBankEnabled)
      throw new BadRequestException({
        message: 'A jornada vigente nesta data não tem banco de horas habilitado. Habilite-o na jornada apenas se houver acordo ou instrumento coletivo que o permita.',
        code: 'TIME_BANK_NOT_ENABLED',
      });
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.overtimeEntry.update({
        where: { id },
        data: { status: dto.decision, destination: dto.decision === 'APPROVED' ? dto.destination : 'UNDEFINED', ratePercent: dto.ratePercent, notes: dto.notes, reviewedById: actor.id, reviewedAt: new Date() },
      });
      if (dto.decision === 'APPROVED' && dto.destination === 'TIME_BANK')
        await tx.timeBankTransaction.create({
          data: { companyId: actor.companyId, employeeId: ot.employeeId, date: ot.date, minutes: ot.minutes, type: 'CREDIT', origin: 'OVERTIME', description: `Hora extra aprovada para banco de horas: ${dto.notes}`.slice(0, 500), attendanceDayId: ot.attendanceDayId, overtimeEntryId: ot.id, createdById: actor.id },
        });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: dto.decision === 'APPROVED' ? AuditAction.APPROVE : AuditAction.REJECT, entity: 'overtime', entityId: id, before: ot, after, justification: dto.notes, context: ctx }, tx);
      return after;
    });
  }

  async balances(actor: AuthUser, q: BalancesQueryDto) {
    const employees = await this.prisma.employee.findMany({
      where: { companyId: actor.companyId, ...(q.departmentId ? { departmentId: q.departmentId } : {}) },
      select: { id: true, fullName: true, registration: true, status: true, department: { select: { name: true } } },
      orderBy: { fullName: 'asc' },
    });
    const sums = await this.prisma.timeBankTransaction.groupBy({ by: ['employeeId'], where: { companyId: actor.companyId }, _sum: { minutes: true } });
    const credits = await this.prisma.timeBankTransaction.groupBy({ by: ['employeeId'], where: { companyId: actor.companyId, minutes: { gt: 0 } }, _sum: { minutes: true } });
    const debits = await this.prisma.timeBankTransaction.groupBy({ by: ['employeeId'], where: { companyId: actor.companyId, minutes: { lt: 0 } }, _sum: { minutes: true } });
    const pick = (arr: { employeeId: string; _sum: { minutes: number | null } }[], id: string) => arr.find((x) => x.employeeId === id)?._sum.minutes ?? 0;
    const rows = employees.map((e) => ({ ...e, balanceMinutes: pick(sums, e.id), creditMinutes: pick(credits, e.id), debitMinutes: pick(debits, e.id) }));
    return {
      employees: rows,
      totals: {
        balanceMinutes: rows.reduce((s, r) => s + r.balanceMinutes, 0),
        positiveMinutes: rows.filter((r) => r.balanceMinutes > 0).reduce((s, r) => s + r.balanceMinutes, 0),
        negativeMinutes: rows.filter((r) => r.balanceMinutes < 0).reduce((s, r) => s + r.balanceMinutes, 0),
      },
    };
  }

  /** Extrato individual com saldo acumulado. */
  async statement(actor: AuthUser, employeeId: string, q: StatementQueryDto) {
    const emp = await this.prisma.employee.findFirst({ where: { id: employeeId, companyId: actor.companyId }, select: { id: true, fullName: true, registration: true } });
    if (!emp) throw new NotFoundException('Colaborador não encontrado.');
    const before = q.from ? await this.prisma.timeBankTransaction.aggregate({ where: { employeeId, date: { lt: new Date(q.from) } }, _sum: { minutes: true } }) : null;
    const txs = await this.prisma.timeBankTransaction.findMany({
      where: { employeeId, ...(q.from || q.to ? { date: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}) },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      include: { reversedBy: { select: { id: true } } },
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: txs.map((t) => t.createdById).filter(Boolean) as string[] } }, select: { id: true, name: true } });
    let running = before?._sum.minutes ?? 0;
    const opening = running;
    const rows = txs.map((t) => {
      running += t.minutes;
      return { ...t, date: isoDate(t.date), balanceAfter: running, responsible: users.find((u) => u.id === t.createdById)?.name ?? 'Sistema', reversed: !!t.reversedBy };
    });
    return {
      employee: emp,
      openingBalanceMinutes: opening,
      closingBalanceMinutes: running,
      creditMinutes: txs.filter((t) => t.minutes > 0).reduce((s, t) => s + t.minutes, 0),
      debitMinutes: txs.filter((t) => t.minutes < 0).reduce((s, t) => s + t.minutes, 0),
      transactions: rows,
    };
  }

  async createTransaction(actor: AuthUser, dto: TransactionDto, ctx: RequestContext) {
    const emp = await this.prisma.employee.findFirst({ where: { id: dto.employeeId, companyId: actor.companyId } });
    if (!emp) throw new NotFoundException('Colaborador não encontrado.');
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } })).timezone;
    if (dto.date > todayIn(tz)) throw new BadRequestException('Não é possível lançar movimentações em data futura.');
    const map = {
      CREDIT: { type: 'CREDIT', sign: 1 },
      DEBIT: { type: 'DEBIT', sign: -1 },
      COMPENSATION: { type: 'COMPENSATION', sign: -1 },
      ADJUSTMENT_CREDIT: { type: 'ADJUSTMENT', sign: 1 },
      ADJUSTMENT_DEBIT: { type: 'ADJUSTMENT', sign: -1 },
    } as const;
    const m = map[dto.kind];
    return this.prisma.$transaction(async (tx) => {
      const t = await tx.timeBankTransaction.create({
        data: { companyId: actor.companyId, employeeId: emp.id, date: new Date(dto.date), minutes: m.sign * dto.minutes, type: m.type, origin: 'MANUAL', description: dto.description, createdById: actor.id },
      });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.CREATE, entity: 'time_bank', entityId: t.id, after: t, justification: dto.description, context: ctx }, tx);
      return t;
    });
  }

  /** Estorno: nova movimentação inversa vinculada (a original nunca é alterada). */
  async reverse(actor: AuthUser, id: string, reason: string, ctx: RequestContext) {
    const t = await this.prisma.timeBankTransaction.findFirst({ where: { id, companyId: actor.companyId }, include: { reversedBy: true } });
    if (!t) throw new NotFoundException('Movimentação não encontrada.');
    if (t.reversedBy) throw new BadRequestException('Movimentação já estornada.');
    if (t.type === 'REVERSAL') throw new BadRequestException('Não é possível estornar um estorno.');
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } })).timezone;
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.timeBankTransaction.create({
        data: { companyId: actor.companyId, employeeId: t.employeeId, date: new Date(todayIn(tz)), minutes: -t.minutes, type: 'REVERSAL', origin: 'MANUAL', description: `Estorno: ${reason}`.slice(0, 500), reversesId: t.id, createdById: actor.id },
      });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.UPDATE, entity: 'time_bank', entityId: t.id, before: t, after: r, justification: reason, context: ctx }, tx);
      return r;
    });
  }
}

@ApiTags('Banco de horas')
@ApiBearerAuth()
@Controller()
export class TimeBankController {
  constructor(private readonly svc: TimeBankService) {}

  @Get('overtime') @RequirePermissions(PERMISSIONS.TIMEBANK_READ) @ApiOperation({ summary: 'Horas extras apuradas (pendentes de análise e analisadas)' })
  overtime(@CurrentUser() u: AuthUser, @Query() q: OvertimeQueryDto) { return this.svc.overtime(u, q); }

  @Post('overtime/:id/review') @HttpCode(200) @RequirePermissions(PERMISSIONS.TIMEBANK_WRITE) @ApiOperation({ summary: 'Aprovar (pagamento ou banco de horas) ou rejeitar hora extra' })
  review(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: OvertimeReviewDto, @ReqContext() c: RequestContext) { return this.svc.reviewOvertime(u, id, dto, c); }

  @Get('time-bank/balances') @RequirePermissions(PERMISSIONS.TIMEBANK_READ) @ApiOperation({ summary: 'Saldos por colaborador' })
  balances(@CurrentUser() u: AuthUser, @Query() q: BalancesQueryDto) { return this.svc.balances(u, q); }

  @Get('time-bank/:employeeId/statement') @RequirePermissions(PERMISSIONS.TIMEBANK_READ) @ApiOperation({ summary: 'Extrato individual com saldo acumulado' })
  statement(@CurrentUser() u: AuthUser, @Param('employeeId', ParseUUIDPipe) id: string, @Query() q: StatementQueryDto) { return this.svc.statement(u, id, q); }

  @Post('time-bank/transactions') @RequirePermissions(PERMISSIONS.TIMEBANK_WRITE) @ApiOperation({ summary: 'Lançar crédito, débito, compensação ou ajuste' })
  create(@CurrentUser() u: AuthUser, @Body() dto: TransactionDto, @ReqContext() c: RequestContext) { return this.svc.createTransaction(u, dto, c); }

  @Post('time-bank/transactions/:id/reverse') @RequirePermissions(PERMISSIONS.TIMEBANK_WRITE) @ApiOperation({ summary: 'Estornar movimentação (lançamento inverso)' })
  reverse(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReverseDto, @ReqContext() c: RequestContext) { return this.svc.reverse(u, id, dto.reason, c); }
}

@Module({ controllers: [TimeBankController], providers: [TimeBankService] })
export class TimeBankModule {}
