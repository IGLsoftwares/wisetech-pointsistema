/** Apresentação de minutos (o cálculo é sempre feito no back-end). */
export function hm(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  const sign = min < 0 ? '-' : '';
  const a = Math.abs(min);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}
export function signedHm(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  return min > 0 ? `+${hm(min)}` : hm(min);
}
export function hoursLabel(min: number): string {
  const h = Math.floor(Math.abs(min) / 60);
  const m = Math.abs(min) % 60;
  return `${min < 0 ? '-' : ''}${h}h${m ? String(m).padStart(2, '0') : ''}`;
}
export function todayISO(tz = 'America/Manaus'): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function addDaysISO(d: string, n: number): string {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
export function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = d.slice(0, 10).split('-');
  return `${day}/${m}/${y}`;
}
export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAYS_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export function weekdayOf(d: string): string {
  return WEEKDAYS[new Date(`${d}T00:00:00Z`).getUTCDay()];
}
