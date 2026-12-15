/**
 * Conversões de fuso horário sem dependências externas (Intl).
 * Datas de calendário são strings 'AAAA-MM-DD'; horários locais são minutos desde 00:00.
 */
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export interface LocalParts {
  date: string; // AAAA-MM-DD
  minutes: number; // minutos desde 00:00 local
  seconds: number;
}

/** Partes locais (data e minutos) de um instante UTC no fuso informado. */
export function toLocal(instant: Date, tz: string): LocalParts {
  const p = Object.fromEntries(fmt(tz).formatToParts(instant).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), seconds: Number(p.second) };
}

/** Deslocamento (minutos) do fuso em relação ao UTC no instante informado. */
export function offsetMinutes(instant: Date, tz: string): number {
  const l = toLocal(instant, tz);
  const asUtc = Date.parse(`${l.date}T00:00:00Z`) + l.minutes * 60_000 + l.seconds * 1000;
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

/**
 * Instante UTC correspondente a uma data local + minutos (pode ultrapassar 1440 para o dia seguinte).
 * Em transições de horário de verão, horários inexistentes avançam e ambíguos usam a primeira ocorrência.
 */
export function fromLocal(date: string, minutes: number, tz: string): Date {
  const naive = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  let guess = naive - offsetMinutes(new Date(naive), tz) * 60_000;
  const second = naive - offsetMinutes(new Date(guess), tz) * 60_000;
  if (second !== guess) guess = Math.min(guess, second);
  return new Date(guess);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function todayIn(tz: string, now = new Date()): string {
  return toLocal(now, tz).date;
}

/** Formata minutos como ±HH:MM. */
export function formatMinutes(m: number): string {
  const sign = m < 0 ? '-' : '';
  const a = Math.abs(m);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

export function parseHHMM(v: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v);
  if (!m) throw new Error(`Horário inválido: ${v}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export const isDateString = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
