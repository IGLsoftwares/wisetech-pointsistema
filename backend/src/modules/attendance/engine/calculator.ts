import { addDays, fromLocal, toLocal } from '../../../common/time/tz';
import type { ConsideredPunch, DayInput, DayResult, DayStatus, Punch } from './types';

export const ENGINE_VERSION = '1.0';
/** Marcações do mesmo colaborador com diferença menor que isto são tratadas como duplicadas. */
export const DUPLICATE_WINDOW_MS = 60_000;
/** Após o fim previsto de uma jornada que vira o dia, marcações até este limite pertencem ao dia anterior. */
export const OVERNIGHT_GRACE_MINUTES = 360;

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

/**
 * Define o dia de referência (apuração) de uma marcação.
 * Se o dia anterior tem jornada que atravessa a meia-noite e a marcação ocorre até
 * OVERNIGHT_GRACE_MINUTES após o fim previsto, ela pertence ao dia anterior.
 */
export function referenceDateFor(
  at: Date,
  tz: string,
  plannedOf: (date: string) => { startMinute: number | null; endMinute: number | null; isWorkday: boolean } | null,
): string {
  const local = toLocal(at, tz);
  const prev = addDays(local.date, -1);
  const p = plannedOf(prev);
  if (p && p.isWorkday && p.startMinute !== null && p.endMinute !== null && p.endMinute < p.startMinute) {
    if (local.minutes <= p.endMinute + OVERNIGHT_GRACE_MINUTES) return prev;
  }
  return local.date;
}

/** Remove marcações duplicadas (mesmo minuto / janela curta), preservando a primeira. */
export function dedupePunches(punches: Punch[]): { kept: Punch[]; duplicates: { punch: Punch; of: Punch }[] } {
  const sorted = [...punches].sort((a, b) => a.at.getTime() - b.at.getTime());
  const kept: Punch[] = [];
  const duplicates: { punch: Punch; of: Punch }[] = [];
  for (const p of sorted) {
    const last = kept[kept.length - 1];
    if (last && p.at.getTime() - last.at.getTime() < DUPLICATE_WINDOW_MS) duplicates.push({ punch: p, of: last });
    else kept.push(p);
  }
  return { kept, duplicates };
}

/** Minutos de sobreposição de [a,b) com o período noturno, em minutos absolutos do eixo local. */
function nightOverlap(startAbs: number, endAbs: number, nightStart: number, nightEnd: number): number {
  let total = 0;
  // percorre janelas noturnas de cada dia coberto (eixo começa no dia de referência às 00:00)
  for (let day = -1; day * 1440 <= endAbs; day++) {
    const ws = day * 1440 + nightStart;
    const we = nightEnd > nightStart ? day * 1440 + nightEnd : (day + 1) * 1440 + nightEnd;
    total += Math.max(0, Math.min(endAbs, we) - Math.max(startAbs, ws));
  }
  return total;
}

/**
 * Calcula a apuração de um dia. Função pura: não altera as marcações originais,
 * não acessa banco de dados e trabalha exclusivamente em minutos inteiros.
 */
export function calculateDay(input: DayInput): DayResult {
  const { date, timezone: tz, planned, rules, holiday } = input;
  const now = input.now ?? new Date();
  const notes: string[] = [];
  const allowance = Math.max(0, input.allowanceMinutes ?? 0);
  const dayStart = fromLocal(date, 0, tz).getTime();
  /** minutos do instante em relação às 00:00 locais do dia de referência (respeita horário de verão) */
  const absMinutes = (d: Date) => {
    const l = toLocal(d, tz);
    const days = Math.round((Date.parse(`${l.date}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
    return days * 1440 + l.minutes;
  };

  const { kept, duplicates } = dedupePunches(input.punches);
  const considered: ConsideredPunch[] = kept.map((p, i) => ({
    id: p.id,
    at: p.at.toISOString(),
    local: toLocal(p.at, tz).date === date ? hhmm(toLocal(p.at, tz).minutes) : `${hhmm(toLocal(p.at, tz).minutes)} (+1)`,
    origin: p.origin,
    role: i % 2 === 0 ? 'IN' : 'OUT',
  }));

  // Trabalho efetivo: soma dos pares entrada/saída completos (duração real, em minutos).
  let worked = 0;
  let breaks = 0;
  let night = 0;
  for (let i = 0; i + 1 < kept.length; i += 2) {
    const ms = kept[i + 1].at.getTime() - kept[i].at.getTime();
    worked += Math.floor(ms / 60_000);
    const s = absMinutes(kept[i].at);
    night += nightOverlap(s, s + Math.floor(ms / 60_000), rules.nightStartMinute, rules.nightEndMinute);
    if (i + 2 < kept.length) breaks += Math.floor((kept[i + 2].at.getTime() - kept[i + 1].at.getTime()) / 60_000);
  }
  const incomplete = kept.length % 2 === 1;
  if (rules.reducedNightHour && night > 0) {
    // Hora noturna reduzida (52min30s): acréscimo calculado em minutos inteiros, sem arredondar para cima.
    const bonus = Math.floor((night * 60) / 52.5) - night;
    worked += bonus;
    notes.push(`Acréscimo de ${bonus} min pela hora noturna reduzida.`);
  }

  const isWorkday = !!planned && planned.isWorkday && planned.expectedMinutes > 0;
  const expected = holiday || !isWorkday ? 0 : planned!.expectedMinutes;

  // Dia em andamento: ainda não terminou o horário previsto (ou o dia, se não houver horário).
  const plannedEndAbs =
    planned && planned.startMinute !== null && planned.endMinute !== null
      ? planned.endMinute < planned.startMinute
        ? 1440 + planned.endMinute
        : planned.endMinute
      : 1440;
  const plannedStartAbs = planned?.startMinute ?? 0;
  const nowAbs = Math.floor((now.getTime() - dayStart) / 60_000);
  const inProgress = nowAbs < plannedEndAbs + rules.toleranceExitMinutes;
  const notStarted = nowAbs < plannedStartAbs;

  let late = 0;
  let earlyLeave = 0;
  const flags = new Set<DayStatus>();

  if (holiday) flags.add('HOLIDAY');
  else if (!isWorkday) flags.add('DAY_OFF');

  if (expected > 0 && planned!.startMinute !== null && kept.length > 0) {
    const firstAbs = absMinutes(kept[0].at);
    const diff = firstAbs - planned!.startMinute!;
    if (diff > rules.toleranceEntryMinutes) late = diff;
    if (!incomplete && kept.length >= 2 && !inProgress) {
      const lastAbs = absMinutes(kept[kept.length - 1].at);
      const early = plannedEndAbs - lastAbs;
      if (early > rules.toleranceExitMinutes) earlyLeave = early;
    }
  }

  // Saldo: diferença entre trabalhado (+ abonos) e previsto, com tolerância diária.
  let balance = 0;
  if (!incomplete && !(expected > 0 && kept.length === 0)) {
    const diff = worked + allowance - expected;
    balance = Math.abs(diff) <= rules.dailyToleranceMinutes && expected > 0 ? 0 : diff;
  } else if (expected > 0 && kept.length === 0 && !inProgress) {
    balance = Math.min(expected, allowance) - expected;
  }
  if (inProgress && expected > 0) balance = Math.max(0, balance); // não lança débito antes do fim do expediente
  const overtime = Math.max(0, balance);

  if (expected > 0 && kept.length === 0) {
    if (!inProgress) flags.add(allowance >= expected ? 'NORMAL' : 'ABSENT');
  } else if (incomplete) {
    if (!inProgress) flags.add('INCOMPLETE');
  }
  if (late > 0) flags.add('LATE');
  if (earlyLeave > 0) flags.add('EARLY_LEAVE');
  if (overtime > 0 && !inProgress) flags.add('OVERTIME');
  if (planned && rules.minBreakMinutes > 0 && worked > 360 && kept.length >= 2 && breaks < rules.minBreakMinutes && !incomplete) {
    flags.add('PENDING_REVIEW');
    notes.push(`Intervalo registrado (${breaks} min) inferior ao mínimo da jornada (${rules.minBreakMinutes} min).`);
  }
  if (duplicates.length) notes.push(`${duplicates.length} marcação(ões) duplicada(s) desconsiderada(s) no cálculo (registros originais preservados).`);
  if (incomplete) notes.push('Número ímpar de marcações: falta registrar uma entrada ou saída.');
  if (!planned) notes.push('Colaborador sem jornada vinculada nesta data.');

  const priority: DayStatus[] = ['HOLIDAY', 'DAY_OFF', 'ABSENT', 'INCOMPLETE', 'PENDING_REVIEW', 'LATE', 'EARLY_LEAVE', 'OVERTIME', 'NORMAL'];
  const status = priority.find((s) => flags.has(s)) ?? 'NORMAL';
  if (holiday && kept.length > 0) notes.push(`Trabalho em feriado (${holiday.name}).`);

  return {
    date,
    status: notStarted && expected > 0 && kept.length === 0 && !holiday ? 'NORMAL' : status,
    flags: [...flags].filter((f) => f !== status),
    expectedMinutes: expected,
    workedMinutes: worked,
    breakMinutes: breaks,
    lateMinutes: late,
    earlyLeaveMinutes: earlyLeave,
    overtimeMinutes: overtime,
    nightMinutes: night,
    allowanceMinutes: allowance,
    balanceMinutes: balance,
    punches: considered.concat(duplicates.map((d) => ({ id: d.punch.id, at: d.punch.at.toISOString(), local: hhmm(toLocal(d.punch.at, tz).minutes), origin: d.punch.origin, role: 'IN' as const, duplicateOf: d.of.id }))),
    ignoredDuplicates: duplicates.length,
    inProgress: inProgress && expected > 0,
    notes,
  };
}
