import { BadRequestException, Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID, Matches } from 'class-validator';
import { CurrentUser, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser } from '../../common/types/auth-user';
import { addDays, daysBetween, eachDay, isoDate, todayIn, toLocal } from '../../common/time/tz';
import { PrismaService } from '../../prisma/prisma.service';
import { loadScheduleContext, recalculateRange, resolvePlanned } from '../attendance/recalc';
import { columnsOf } from '../attendance/attendance.service';

class DashboardQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string;
  @ApiPropertyOptional({ example: '2026-12-15' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
}

/** ISO-8601: segunda-feira da semana. */
const weekStart = (d: string) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async get(actor: AuthUser, q: DashboardQueryDto) {
    const company = await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } });
    const tz = company.timezone;
    const now = new Date();
    const today = todayIn(tz, now);
    const to = q.to && q.to < today ? q.to : today;
    const from = q.from ?? `${today.slice(0, 7)}-01`;
    if (from > to) throw new BadRequestException('Período inválido.');
    if (daysBetween(from, to) > 400) throw new BadRequestException('Período máximo: 13 meses.');

    const empWhere = { companyId: actor.companyId, ...(q.departmentId ? { departmentId: q.departmentId } : {}) };
    const employees = await this.prisma.employee.findMany({ where: { ...empWhere, status: { not: 'INACTIVE' } }, select: { id: true, fullName: true, departmentId: true, department: { select: { name: true } } } });
    const ids = employees.map((e) => e.id);
    await recalculateRange(this.prisma, actor.companyId, ids, today, today, now);

    // ---- Hoje (tempo real) ----
    const ctx = await loadScheduleContext(this.prisma, ids);
    const todays = await this.prisma.attendanceDay.findMany({ where: { employeeId: { in: ids }, date: new Date(today) } });
    const nowMin = toLocal(now, tz).minutes;
    let present = 0, absent = 0, late = 0, onBreak = 0, noEntry = 0, workedToday = 0, expectedToday = 0;
    for (const e of employees) {
      const d = todays.find((x) => x.employeeId === e.id);
      const plan = resolvePlanned(ctx.get(e.id), today);
      const cols = columnsOf(d?.punches);
      const expected = d?.expectedMinutes ?? 0;
      if (expected > 0) expectedToday++;
      workedToday += d?.workedMinutes ?? 0;
      if (cols.count % 2 === 1 && cols.inProgress) {
        const list = ((d?.punches as { list?: { at: string; duplicateOf?: string }[] })?.list ?? []).filter((p) => !p.duplicateOf);
        workedToday += Math.max(0, Math.floor((now.getTime() - new Date(list[list.length - 1].at).getTime()) / 60_000));
      }
      if (cols.count > 0) present++;
      if ((d?.lateMinutes ?? 0) > 0) late++;
      if (cols.count === 2 && plan?.planned.breakStartMinute != null && cols.inProgress) onBreak++;
      if (expected > 0 && cols.count === 0) {
        const start = (plan?.planned.startMinute ?? 0) + (plan?.rules.toleranceEntryMinutes ?? 0);
        if (nowMin > start || !cols.inProgress) absent++;
        else noEntry++;
      }
    }

    // ---- Período ----
    const days = await this.prisma.attendanceDay.findMany({
      where: { employeeId: { in: ids }, date: { gte: new Date(from), lte: new Date(to) } },
      select: { employeeId: true, date: true, status: true, expectedMinutes: true, workedMinutes: true, lateMinutes: true, overtimeMinutes: true, balanceMinutes: true },
    });
    const daily = eachDay(from, to).map((date) => {
      const ds = days.filter((d) => isoDate(d.date) === date);
      const expected = ds.filter((d) => d.expectedMinutes > 0).length;
      const presentN = ds.filter((d) => d.workedMinutes > 0 && d.expectedMinutes > 0).length;
      return {
        date,
        expected,
        present: presentN,
        absent: ds.filter((d) => d.status === 'ABSENT').length,
        late: ds.filter((d) => d.lateMinutes > 0).length,
        rate: expected ? Math.round((presentN / expected) * 1000) / 10 : null,
        overtimeMinutes: ds.reduce((s, d) => s + d.overtimeMinutes, 0),
      };
    });
    const group = (key: (d: string) => string) => {
      const m = new Map<string, { expected: number; present: number; absent: number; late: number }>();
      for (const d of daily) {
        const k = key(d.date);
        const g = m.get(k) ?? { expected: 0, present: 0, absent: 0, late: 0 };
        g.expected += d.expected; g.present += d.present; g.absent += d.absent; g.late += d.late;
        m.set(k, g);
      }
      return [...m.entries()].map(([period, g]) => ({ period, ...g, rate: g.expected ? Math.round((g.present / g.expected) * 1000) / 10 : null }));
    };
    const overtimeByEmployee = employees
      .map((e) => ({ id: e.id, name: e.fullName, minutes: days.filter((d) => d.employeeId === e.id).reduce((s, d) => s + d.overtimeMinutes, 0) }))
      .filter((x) => x.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 10);
    const depts = [...new Map(employees.map((e) => [e.departmentId, e.department.name])).entries()];
    const byDepartment = depts.map(([id, name]) => {
      const set = new Set(employees.filter((e) => e.departmentId === id).map((e) => e.id));
      const ds = days.filter((d) => set.has(d.employeeId) && d.expectedMinutes > 0);
      const p = ds.filter((d) => d.workedMinutes > 0).length;
      return { id, name, employees: set.size, expectedDays: ds.length, presentDays: p, rate: ds.length ? Math.round((p / ds.length) * 1000) / 10 : null, lateDays: ds.filter((d) => d.lateMinutes > 0).length, absentDays: ds.filter((d) => d.status === 'ABSENT').length };
    });

    const [bank, pendingAbsences, pendingDays, totalEmployees] = await Promise.all([
      this.prisma.timeBankTransaction.aggregate({ where: { companyId: actor.companyId, employeeId: { in: ids } }, _sum: { minutes: true } }),
      this.prisma.absence.count({ where: { companyId: actor.companyId, employeeId: { in: ids }, status: { in: ['PENDING', 'IN_REVIEW'] } } }),
      this.prisma.attendanceDay.count({ where: { employeeId: { in: ids }, date: { gte: new Date(from), lte: new Date(to) }, status: { in: ['INCOMPLETE', 'PENDING_REVIEW'] } } }),
      this.prisma.employee.count({ where: { ...empWhere, status: { not: 'INACTIVE' } } }),
    ]);

    // ---- Atividades recentes ----
    const [records, justifications, adminChanges, imports, devices, unmatched] = await Promise.all([
      this.prisma.timeRecord.findMany({ where: { companyId: actor.companyId, employeeId: { in: ids } }, orderBy: { recordedAt: 'desc' }, take: 8, include: { employee: { select: { fullName: true } } } }),
      this.prisma.justification.findMany({ where: { absence: { companyId: actor.companyId } }, orderBy: { createdAt: 'desc' }, take: 5, include: { absence: { include: { employee: { select: { fullName: true } } } } } }),
      this.prisma.auditLog.findMany({ where: { companyId: actor.companyId, action: { notIn: ['LOGIN', 'LOGOUT', 'LOGIN_FAILED'] } }, orderBy: { createdAt: 'desc' }, take: 8, include: { user: { select: { name: true } } } }),
      this.prisma.import.findMany({ where: { companyId: actor.companyId }, orderBy: { createdAt: 'desc' }, take: 5 }),
      this.prisma.device.findMany({ where: { companyId: actor.companyId, active: true }, include: { syncLogs: { orderBy: { startedAt: 'desc' }, take: 5 }, _count: { select: { events: true } } } }),
      this.prisma.deviceEvent.count({ where: { companyId: actor.companyId, processingStatus: { in: ['UNMATCHED', 'ERROR'] } } }),
    ]);

    return {
      period: { from, to, today, timezone: tz },
      indicators: {
        totalEmployees,
        expectedToday,
        presentToday: present,
        absentToday: absent,
        lateToday: late,
        onBreak,
        noEntry,
        workedTodayMinutes: workedToday,
        overtimePeriodMinutes: days.reduce((s, d) => s + d.overtimeMinutes, 0),
        timeBankTotalMinutes: bank._sum.minutes ?? 0,
        pendingOccurrences: pendingAbsences + pendingDays,
      },
      charts: {
        daily,
        weekly: group(weekStart),
        monthly: group((d) => d.slice(0, 7)),
        overtimeByEmployee,
        byDepartment,
      },
      recent: {
        records: records.map((r) => ({ id: r.id, employee: r.employee.fullName, at: r.recordedAt, origin: r.origin })),
        justifications: justifications.map((j) => ({ id: j.id, employee: j.absence.employee.fullName, type: j.absence.type, status: j.absence.status, at: j.createdAt })),
        adminChanges: adminChanges.map((a) => ({ id: a.id, user: a.user?.name ?? 'Sistema', action: a.action, entity: a.entity, at: a.createdAt })),
        imports: imports.map((i) => ({ id: i.id, fileName: i.fileName, status: i.status, total: i.totalRows, imported: i.importedRows, errors: i.errorRows, at: i.createdAt })),
        syncProblems: [
          ...devices.flatMap((d) => d.syncLogs.filter((l) => l.status === 'FAILED' || l.status === 'PARTIAL').map((l) => ({ device: d.name, at: l.startedAt, message: l.message ?? l.status }))),
          ...(unmatched ? [{ device: 'Eventos sem colaborador identificado', at: null, message: `${unmatched} evento(s) aguardando vínculo` }] : []),
        ],
      },
      devices: devices.map((d) => ({
        id: d.id,
        name: d.name,
        manufacturer: d.manufacturer,
        model: d.model,
        connector: d.connector,
        status: d.status,
        lastCommunicationAt: d.lastCommunicationAt,
        lastSyncAt: d.lastSyncAt,
        events: d._count.events,
        lastError: d.lastError,
        isDemo: d.isDemo,
      })),
    };
  }
}

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly svc: DashboardService) {}

  @Get() @RequirePermissions(PERMISSIONS.DASHBOARD_VIEW) @ApiOperation({ summary: 'Indicadores, gráficos, atividades e equipamentos (filtros: período, departamento)' })
  get(@CurrentUser() u: AuthUser, @Query() q: DashboardQueryDto) { return this.svc.get(u, q); }
}

@Module({ controllers: [DashboardController], providers: [DashboardService] })
export class DashboardModule {}
