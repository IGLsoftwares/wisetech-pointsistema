/**
 * Registros derivados da apuração:
 *  - ocorrências automáticas (falta a classificar, atraso, saída antecipada, registro incompleto),
 *    sempre PENDENTES de análise — nunca classificadas como injustificadas automaticamente;
 *  - horas extras pendentes de análise (sem destino definido: não há conversão automática
 *    para banco de horas).
 * Se o recálculo mostrar que a situação deixou de existir, a pendência é encerrada com
 * observação (o registro é preservado).
 */
import type { AbsenceType, Prisma, PrismaClient } from '../../generated/prisma/client';
import type { DayResult } from './engine/types';

type Db = PrismaClient | Prisma.TransactionClient;

const AUTO_TYPES: AbsenceType[] = ['ABSENCE', 'LATE', 'EARLY_LEAVE', 'INCOMPLETE_RECORD'];
const RESOLVED_NOTE = 'Encerrada automaticamente: o recálculo da apuração não indica mais esta ocorrência.';

function detected(r: DayResult): { type: AbsenceType; minutes: number | null; description: string }[] {
  const all = [r.status, ...r.flags];
  const out: { type: AbsenceType; minutes: number | null; description: string }[] = [];
  if (all.includes('ABSENT')) out.push({ type: 'ABSENCE', minutes: r.expectedMinutes - r.allowanceMinutes, description: 'Sem marcações em dia de trabalho previsto.' });
  if (r.lateMinutes > 0) out.push({ type: 'LATE', minutes: r.lateMinutes, description: `Entrada ${r.lateMinutes} min após o horário previsto.` });
  if (r.earlyLeaveMinutes > 0) out.push({ type: 'EARLY_LEAVE', minutes: r.earlyLeaveMinutes, description: `Saída ${r.earlyLeaveMinutes} min antes do horário previsto.` });
  if (all.includes('INCOMPLETE')) out.push({ type: 'INCOMPLETE_RECORD', minutes: null, description: 'Número ímpar de marcações no dia.' });
  return out;
}

export async function syncDerived(db: Db, companyId: string, employeeId: string, results: DayResult[]) {
  const done = results.filter((r) => !r.inProgress);
  if (!done.length) return;
  const dates = done.map((r) => new Date(r.date));
  // consultas sequenciais: `db` pode ser um cliente de transação (sem consultas concorrentes)
  const occurrences = await db.absence.findMany({ where: { employeeId, origin: 'SYSTEM', startDate: { in: dates }, type: { in: AUTO_TYPES } } });
  const overtime = await db.overtimeEntry.findMany({ where: { employeeId, date: { in: dates } } });
  const days = await db.attendanceDay.findMany({ where: { employeeId, date: { in: dates } }, select: { id: true, date: true } });
  const dayId = new Map(days.map((d) => [d.date.toISOString().slice(0, 10), d.id]));

  for (const r of done) {
    const want = detected(r);
    const existing = occurrences.filter((o) => o.startDate.toISOString().slice(0, 10) === r.date);
    for (const w of want) {
      const o = existing.find((x) => x.type === w.type);
      if (!o)
        await db.absence.create({
          data: { companyId, employeeId, attendanceDayId: dayId.get(r.date), type: w.type, origin: 'SYSTEM', startDate: new Date(r.date), endDate: new Date(r.date), minutes: w.minutes, description: w.description, status: 'PENDING' },
        });
      else if (o.status === 'PENDING' && o.minutes !== w.minutes) await db.absence.update({ where: { id: o.id }, data: { minutes: w.minutes, description: w.description } });
    }
    for (const o of existing.filter((x) => (x.status === 'PENDING' || x.status === 'IN_REVIEW') && !want.some((w) => w.type === x.type)))
      await db.absence.update({ where: { id: o.id }, data: { status: 'REJECTED', reviewNotes: RESOLVED_NOTE, reviewedAt: new Date() } });

    const ot = overtime.find((x) => x.date.toISOString().slice(0, 10) === r.date);
    if (r.overtimeMinutes > 0) {
      if (!ot)
        await db.overtimeEntry.create({ data: { companyId, employeeId, attendanceDayId: dayId.get(r.date), date: new Date(r.date), minutes: r.overtimeMinutes, nightMinutes: Math.min(r.nightMinutes, r.overtimeMinutes) } });
      else if (ot.status === 'PENDING' && ot.minutes !== r.overtimeMinutes) await db.overtimeEntry.update({ where: { id: ot.id }, data: { minutes: r.overtimeMinutes } });
    } else if (ot && ot.status === 'PENDING') {
      await db.overtimeEntry.update({ where: { id: ot.id }, data: { status: 'REJECTED', notes: RESOLVED_NOTE, reviewedAt: new Date() } });
    }
  }
}
