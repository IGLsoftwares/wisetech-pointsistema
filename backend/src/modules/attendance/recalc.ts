/**
 * Recálculo da apuração diária. Independente do NestJS: recebe o cliente Prisma
 * (usado pela API, pelo seed e por scripts). O back-end é a fonte oficial dos resultados.
 */
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { addDays, daysBetween, eachDay, isoDate, todayIn, weekday } from '../../common/time/tz';
import { calculateDay, ENGINE_VERSION, referenceDateFor } from './engine/calculator';
import { syncDerived } from './derived';
import type { DayResult, PlannedDay, ScheduleRules } from './engine/types';

type Db = PrismaClient | Prisma.TransactionClient;

export interface EmployeeScheduleContext {
  assignments: { scheduleId: string; effectiveFrom: Date; effectiveTo: Date | null }[];
  versions: Map<
    string,
    ({
      id: string;
      effectiveFrom: Date;
      effectiveTo: Date | null;
      cycleLengthDays: number | null;
      cycleAnchorDate: Date | null;
      days: { dayIndex: number; isWorkday: boolean; startMinute: number | null; endMinute: number | null; breakStartMinute: number | null; breakEndMinute: number | null; expectedMinutes: number }[];
      schedule: { type: string };
    } & ScheduleRules)[]
  >;
}

/** Carrega vínculos e versões de jornada de um conjunto de colaboradores. */
export async function loadScheduleContext(db: Db, employeeIds: string[]): Promise<Map<string, EmployeeScheduleContext>> {
  const assignments = await db.scheduleAssignment.findMany({ where: { employeeId: { in: employeeIds } }, orderBy: { effectiveFrom: 'asc' } });
  const scheduleIds = [...new Set(assignments.map((a) => a.scheduleId))];
  const versions = await db.workScheduleVersion.findMany({
    where: { scheduleId: { in: scheduleIds } },
    include: { days: true, schedule: { select: { type: true } } },
    orderBy: { effectiveFrom: 'asc' },
  });
  const byScheduleId = new Map<string, typeof versions>();
  for (const v of versions) byScheduleId.set(v.scheduleId, [...(byScheduleId.get(v.scheduleId) ?? []), v]);
  const out = new Map<string, EmployeeScheduleContext>();
  for (const id of employeeIds) out.set(id, { assignments: assignments.filter((a) => a.employeeId === id), versions: byScheduleId as EmployeeScheduleContext['versions'] });
  return out;
}

const inRange = (date: string, from: Date, to: Date | null) => isoDate(from) <= date && (!to || isoDate(to) >= date);

/** Jornada prevista e regras vigentes para o colaborador na data. */
export function resolvePlanned(ctx: EmployeeScheduleContext | undefined, date: string) {
  const assignment = ctx?.assignments.filter((a) => inRange(date, a.effectiveFrom, a.effectiveTo)).pop();
  if (!assignment) return null;
  const version = (ctx!.versions.get(assignment.scheduleId) ?? []).filter((v) => inRange(date, v.effectiveFrom, v.effectiveTo)).pop();
  if (!version) return null;
  let dayIndex = weekday(date);
  if (version.schedule.type === 'ROTATION' && version.cycleLengthDays && version.cycleAnchorDate) {
    const n = daysBetween(isoDate(version.cycleAnchorDate), date);
    dayIndex = ((n % version.cycleLengthDays) + version.cycleLengthDays) % version.cycleLengthDays;
  }
  const d = version.days.find((x) => x.dayIndex === dayIndex);
  const planned: PlannedDay = d
    ? { isWorkday: d.isWorkday, startMinute: d.startMinute, endMinute: d.endMinute, breakStartMinute: d.breakStartMinute, breakEndMinute: d.breakEndMinute, expectedMinutes: d.expectedMinutes }
    : { isWorkday: false, startMinute: null, endMinute: null, breakStartMinute: null, breakEndMinute: null, expectedMinutes: 0 };
  const rules: ScheduleRules = {
    toleranceEntryMinutes: version.toleranceEntryMinutes,
    toleranceExitMinutes: version.toleranceExitMinutes,
    dailyToleranceMinutes: version.dailyToleranceMinutes,
    minBreakMinutes: version.minBreakMinutes,
    nightStartMinute: version.nightStartMinute,
    nightEndMinute: version.nightEndMinute,
    reducedNightHour: version.reducedNightHour,
  };
  return { planned, rules, versionId: version.id };
}

export const DEFAULT_RULES: ScheduleRules = {
  toleranceEntryMinutes: 0,
  toleranceExitMinutes: 0,
  dailyToleranceMinutes: 0,
  minBreakMinutes: 0,
  nightStartMinute: 1320,
  nightEndMinute: 300,
  reducedNightHour: false,
};

export async function loadHolidays(db: Db, companyId: string, from: string, to: string) {
  const all = await db.holiday.findMany({ where: { companyId } });
  return (date: string) =>
    all.find((h) => isoDate(h.date) === date || (h.recurring && isoDate(h.date).slice(5) === date.slice(5) && isoDate(h.date) <= date)) ?? null;
}

/** Calcula o dia de referência de uma marcação usando a jornada do colaborador. */
export async function computeReferenceDate(db: Db, employeeId: string, at: Date, tz: string): Promise<string> {
  const ctx = (await loadScheduleContext(db, [employeeId])).get(employeeId);
  return referenceDateFor(at, tz, (date) => resolvePlanned(ctx, date)?.planned ?? null);
}

/**
 * Recalcula e grava a apuração de cada dia do intervalo (limitado a hoje).
 * Respeita admissão/desligamento; desconsidera marcações anuladas por ajuste aprovado.
 */
export async function recalculateRange(
  db: Db,
  companyId: string,
  employeeIds: string[],
  from: string,
  to: string,
  now = new Date(),
): Promise<Map<string, DayResult[]>> {
  const company = await db.company.findUniqueOrThrow({ where: { id: companyId }, select: { timezone: true } });
  const tz = company.timezone;
  const today = todayIn(tz, now);
  const last = to > today ? today : to;
  const result = new Map<string, DayResult[]>();
  if (from > last || employeeIds.length === 0) return result;

  const employees = await db.employee.findMany({ where: { id: { in: employeeIds }, companyId }, select: { id: true, admissionDate: true, terminationDate: true } });
  const ctx = await loadScheduleContext(db, employees.map((e) => e.id));
  const holidayOf = await loadHolidays(db, companyId, from, last);
  const records = await db.timeRecord.findMany({
    where: { companyId, employeeId: { in: employeeIds }, referenceDate: { gte: new Date(from), lte: new Date(last) } },
    orderBy: { recordedAt: 'asc' },
  });
  const adjustments = await db.attendanceAdjustment.findMany({
    where: { companyId, employeeId: { in: employeeIds }, date: { gte: new Date(from), lte: new Date(last) }, status: 'APPROVED', revokedAt: null },
  });
  const disregarded = new Set(adjustments.filter((a) => a.type === 'DISREGARD_PUNCH' && a.timeRecordId).map((a) => a.timeRecordId!));

  for (const e of employees) {
    const days: DayResult[] = [];
    const start = isoDate(e.admissionDate) > from ? isoDate(e.admissionDate) : from;
    const end = e.terminationDate && isoDate(e.terminationDate) < last ? isoDate(e.terminationDate) : last;
    for (const date of start <= end ? eachDay(start, end) : []) {
      const resolved = resolvePlanned(ctx.get(e.id), date);
      const holiday = holidayOf(date);
      const punches = records
        .filter((r) => r.employeeId === e.id && isoDate(r.referenceDate) === date && !disregarded.has(r.id))
        .map((r) => ({ id: r.id, at: r.recordedAt, origin: r.origin }));
      const allowance = adjustments
        .filter((a) => a.employeeId === e.id && a.type === 'ALLOWANCE' && isoDate(a.date) === date)
        .reduce((s, a) => s + (a.minutes ?? 0), 0);
      const r = calculateDay({ date, timezone: tz, planned: resolved?.planned ?? null, rules: resolved?.rules ?? DEFAULT_RULES, holiday: holiday ? { name: holiday.name } : null, punches, allowanceMinutes: allowance, now });
      days.push(r);
      const data = {
        scheduleVersionId: resolved?.versionId ?? null,
        expectedMinutes: r.expectedMinutes,
        workedMinutes: r.workedMinutes,
        breakMinutes: r.breakMinutes,
        lateMinutes: r.lateMinutes,
        earlyLeaveMinutes: r.earlyLeaveMinutes,
        overtimeMinutes: r.overtimeMinutes,
        nightMinutes: r.nightMinutes,
        allowanceMinutes: r.allowanceMinutes,
        balanceMinutes: r.balanceMinutes,
        status: r.status,
        flags: r.flags,
        punches: { list: r.punches, notes: r.notes, inProgress: r.inProgress } as unknown as Prisma.InputJsonValue,
        calculatedAt: now,
        engineVersion: ENGINE_VERSION,
      };
      await db.attendanceDay.upsert({
        where: { employeeId_date: { employeeId: e.id, date: new Date(date) } },
        create: { companyId, employeeId: e.id, date: new Date(date), ...data },
        update: data,
      });
    }
    await syncDerived(db, companyId, e.id, days);
    result.set(e.id, days);
  }
  return result;
}

export { addDays };
