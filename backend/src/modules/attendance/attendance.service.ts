import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { addDays, daysBetween, fromLocal, isoDate, parseHHMM, todayIn } from '../../common/time/tz';
import { paginate, skipTake } from '../../common/http/pagination';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { recalculateRange, resolvePlanned, loadScheduleContext } from './recalc';
import type { ConsideredPunch } from './engine/types';
import type { AttendanceQueryDto, CreateAdjustmentDto, MonthQueryDto, RecalcDto } from './dto/attendance.dto';

interface StoredPunches {
  list?: ConsideredPunch[];
  notes?: string[];
  inProgress?: boolean;
}

/** Colunas da tabela principal: entrada, saída p/ intervalo, retorno, saída final. */
export function columnsOf(punches: unknown) {
  const list = ((punches as StoredPunches)?.list ?? []).filter((p) => !p.duplicateOf);
  const origins = [...new Set(list.map((p) => p.origin))];
  const byIdx = (i: number) => list[i]?.local ?? null;
  const last = list.length > 1 ? list[list.length - 1].local : null;
  return {
    entry: byIdx(0),
    breakOut: list.length >= 4 ? byIdx(1) : null,
    breakIn: list.length >= 4 ? byIdx(2) : null,
    exit: list.length >= 4 ? byIdx(3) : list.length === 2 || list.length === 3 ? (list.length === 2 ? last : byIdx(1)) : null,
    extra: list.length > 4 ? list.slice(4).map((p) => p.local) : [],
    count: list.length,
    origins,
    notes: (punches as StoredPunches)?.notes ?? [],
    inProgress: !!(punches as StoredPunches)?.inProgress,
  };
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async tz(companyId: string) {
    return (await this.prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { timezone: true } })).timezone;
  }

  /** Atualiza a apuração de hoje (dia em andamento) antes de consultas que o incluem. */
  async refreshToday(companyId: string, employeeIds?: string[]) {
    const tz = await this.tz(companyId);
    const today = todayIn(tz);
    const ids = employeeIds ?? (await this.prisma.employee.findMany({ where: { companyId, status: { not: 'INACTIVE' } }, select: { id: true } })).map((e) => e.id);
    await recalculateRange(this.prisma, companyId, ids, today, today);
    return today;
  }

  async listDays(actor: AuthUser, q: AttendanceQueryDto) {
    if (q.from > q.to) throw new BadRequestException('A data inicial deve ser anterior à final.');
    if (daysBetween(q.from, q.to) > 92) throw new BadRequestException('Período máximo de consulta: 3 meses.');
    const today = await this.refreshToday(actor.companyId, q.employeeId ? [q.employeeId] : undefined);
    const where: Prisma.AttendanceDayWhereInput = {
      companyId: actor.companyId,
      date: { gte: new Date(q.from), lte: new Date(q.to > today ? today : q.to) },
      ...(q.employeeId ? { employeeId: q.employeeId } : {}),
      ...(q.departmentId ? { employee: { departmentId: q.departmentId } } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.origin ? { employee: { ...(q.departmentId ? { departmentId: q.departmentId } : {}), timeRecords: { some: { origin: q.origin as never, referenceDate: { gte: new Date(q.from), lte: new Date(q.to) } } } } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.attendanceDay.findMany({
        where,
        include: { employee: { select: { id: true, fullName: true, registration: true, department: { select: { name: true } } } } },
        orderBy: [{ date: 'desc' }, { employee: { fullName: 'asc' } }],
        ...skipTake(q.page, q.pageSize),
      }),
      this.prisma.attendanceDay.count({ where }),
    ]);
    return paginate(
      rows.map((r) => ({ ...r, date: isoDate(r.date), columns: columnsOf(r.punches), punches: undefined })),
      total,
      q.page,
      q.pageSize,
    );
  }

  /** Visão mensal (espelho) de um colaborador, com totais. */
  async month(actor: AuthUser, q: MonthQueryDto) {
    const emp = await this.prisma.employee.findFirst({ where: { id: q.employeeId, companyId: actor.companyId }, include: { department: true, position: true } });
    if (!emp) throw new NotFoundException('Colaborador não encontrado.');
    const from = `${q.month}-01`;
    const to = addDays(addDays(from, 32).slice(0, 8) + '01', -1);
    const today = await this.refreshToday(actor.companyId, [emp.id]);
    const days = await this.prisma.attendanceDay.findMany({ where: { employeeId: emp.id, date: { gte: new Date(from), lte: new Date(to) } }, orderBy: { date: 'asc' } });
    const list = days.map((d) => ({ ...d, date: isoDate(d.date), columns: columnsOf(d.punches), punches: undefined }));
    const sum = (k: keyof (typeof days)[number]) => days.reduce((s, d) => s + (d[k] as number), 0);
    return {
      employee: { id: emp.id, fullName: emp.fullName, registration: emp.registration, department: emp.department.name, position: emp.position.name, cpf: emp.cpf },
      month: q.month,
      from,
      to,
      today,
      days: list,
      totals: {
        expectedMinutes: sum('expectedMinutes'),
        workedMinutes: sum('workedMinutes'),
        lateMinutes: sum('lateMinutes'),
        earlyLeaveMinutes: sum('earlyLeaveMinutes'),
        overtimeMinutes: sum('overtimeMinutes'),
        nightMinutes: sum('nightMinutes'),
        balanceMinutes: sum('balanceMinutes'),
        absentDays: days.filter((d) => d.status === 'ABSENT').length,
      },
    };
  }

  /** Detalhes do dia: marcações originais (com origem e evento bruto), ajustes e cálculo. */
  async dayDetail(actor: AuthUser, employeeId: string, date: string) {
    const emp = await this.prisma.employee.findFirst({ where: { id: employeeId, companyId: actor.companyId }, select: { id: true, fullName: true, registration: true } });
    if (!emp) throw new NotFoundException('Colaborador não encontrado.');
    const tz = await this.tz(actor.companyId);
    await recalculateRange(this.prisma, actor.companyId, [employeeId], date, date);
    const [day, records, adjustments, ctx] = await Promise.all([
      this.prisma.attendanceDay.findUnique({ where: { employeeId_date: { employeeId, date: new Date(date) } } }),
      this.prisma.timeRecord.findMany({ where: { employeeId, referenceDate: new Date(date) }, include: { deviceEvent: { include: { device: { select: { name: true } } } } }, orderBy: { recordedAt: 'asc' } }),
      this.prisma.attendanceAdjustment.findMany({ where: { employeeId, date: new Date(date) }, orderBy: { createdAt: 'asc' } }),
      loadScheduleContext(this.prisma, [employeeId]),
    ]);
    const users = await this.prisma.user.findMany({ where: { id: { in: adjustments.map((a) => a.createdById) } }, select: { id: true, name: true } });
    const disregarded = new Set(adjustments.filter((a) => a.type === 'DISREGARD_PUNCH' && a.status === 'APPROVED' && !a.revokedAt).map((a) => a.timeRecordId));
    const planned = resolvePlanned(ctx.get(employeeId), date);
    return {
      employee: emp,
      date,
      timezone: tz,
      planned: planned?.planned ?? null,
      rules: planned?.rules ?? null,
      result: day ? { ...day, date: isoDate(day.date), columns: columnsOf(day.punches), notes: (day.punches as StoredPunches)?.notes ?? [] } : null,
      records: records.map((r) => ({
        id: r.id,
        recordedAt: r.recordedAt,
        origin: r.origin,
        nsr: r.nsr,
        disregarded: disregarded.has(r.id),
        device: r.deviceEvent?.device?.name ?? null,
        rawPayload: r.deviceEvent?.rawPayload ?? null,
        receivedAt: r.deviceEvent?.receivedAt ?? r.createdAt,
      })),
      adjustments: adjustments.map((a) => ({ ...a, date: isoDate(a.date), createdBy: users.find((u) => u.id === a.createdById)?.name ?? null })),
    };
  }

  async createAdjustment(actor: AuthUser, dto: CreateAdjustmentDto, ctx: RequestContext) {
    const emp = await this.prisma.employee.findFirst({ where: { id: dto.employeeId, companyId: actor.companyId } });
    if (!emp) throw new NotFoundException('Colaborador não encontrado.');
    const tz = await this.tz(actor.companyId);
    if (dto.date > todayIn(tz)) throw new BadRequestException('Não é possível ajustar datas futuras.');
    if (dto.date < isoDate(emp.admissionDate)) throw new BadRequestException('Data anterior à admissão.');
    const adj = await this.prisma.$transaction(async (tx) => {
      let timeRecordId: string | null = null;
      let punchTime: Date | null = null;
      if (dto.type === 'ADD_PUNCH') {
        punchTime = fromLocal(dto.date, parseHHMM(dto.time!) + (dto.nextDay ? 1440 : 0), tz);
        if (punchTime > new Date()) throw new BadRequestException('A marcação incluída não pode estar no futuro.');
        const r = await tx.timeRecord.create({
          data: { companyId: actor.companyId, employeeId: emp.id, recordedAt: punchTime, referenceDate: new Date(dto.date), origin: 'MANUAL', createdById: actor.id },
        });
        timeRecordId = r.id;
      } else if (dto.type === 'DISREGARD_PUNCH') {
        const r = await tx.timeRecord.findFirst({ where: { id: dto.timeRecordId, employeeId: emp.id, referenceDate: new Date(dto.date) } });
        if (!r) throw new BadRequestException('Marcação não encontrada neste dia.');
        const already = await tx.attendanceAdjustment.count({ where: { timeRecordId: r.id, type: 'DISREGARD_PUNCH', revokedAt: null } });
        if (already) throw new BadRequestException('Esta marcação já está desconsiderada.');
        timeRecordId = r.id;
        punchTime = r.recordedAt;
      }
      const a = await tx.attendanceAdjustment.create({
        data: {
          companyId: actor.companyId,
          employeeId: emp.id,
          date: new Date(dto.date),
          type: dto.type,
          timeRecordId,
          punchTime,
          minutes: dto.type === 'ALLOWANCE' ? dto.minutes : null,
          reason: dto.reason,
          status: 'APPROVED',
          createdById: actor.id,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
      });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.ATTENDANCE_ADJUSTMENT, entity: 'attendance', entityId: `${emp.id}:${dto.date}`, after: a, justification: dto.reason, context: ctx }, tx);
      return a;
    });
    await recalculateRange(this.prisma, actor.companyId, [emp.id], dto.date, dto.date);
    return adj;
  }

  /** Revoga um ajuste (sem apagá-lo). Marcação manual incluída deixa de contar via ajuste de desconsideração. */
  async revokeAdjustment(actor: AuthUser, id: string, reason: string, ctx: RequestContext) {
    const a = await this.prisma.attendanceAdjustment.findFirst({ where: { id, companyId: actor.companyId } });
    if (!a) throw new NotFoundException('Ajuste não encontrado.');
    if (a.revokedAt) throw new BadRequestException('Ajuste já revogado.');
    await this.prisma.$transaction(async (tx) => {
      await tx.attendanceAdjustment.update({ where: { id }, data: { revokedAt: new Date() } });
      if (a.type === 'ADD_PUNCH' && a.timeRecordId)
        await tx.attendanceAdjustment.create({
          data: { companyId: a.companyId, employeeId: a.employeeId, date: a.date, type: 'DISREGARD_PUNCH', timeRecordId: a.timeRecordId, punchTime: a.punchTime, reason: `Revogação da inclusão: ${reason}`, status: 'APPROVED', createdById: actor.id, reviewedById: actor.id, reviewedAt: new Date() },
        });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.ATTENDANCE_ADJUSTMENT, entity: 'attendance_adjustment', entityId: id, before: a, after: { revoked: true }, justification: reason, context: ctx }, tx);
    });
    await recalculateRange(this.prisma, actor.companyId, [a.employeeId], isoDate(a.date), isoDate(a.date));
    return { success: true };
  }

  async recalc(actor: AuthUser, dto: RecalcDto) {
    if (daysBetween(dto.from, dto.to) > 366 || dto.from > dto.to) throw new BadRequestException('Período inválido (máx. 1 ano).');
    const ids = dto.employeeId
      ? [dto.employeeId]
      : (await this.prisma.employee.findMany({ where: { companyId: actor.companyId }, select: { id: true } })).map((e) => e.id);
    const res = await recalculateRange(this.prisma, actor.companyId, ids, dto.from, dto.to);
    return { employees: res.size, days: [...res.values()].reduce((s, d) => s + d.length, 0) };
  }
}
