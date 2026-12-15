/**
 * Atividade de DEMONSTRAÇÃO: marcações fictícias dos últimos dias para alimentar
 * dashboard, controle de ponto e relatórios. Determinística (mesmo resultado a cada
 * execução) e idempotente (a deduplicação do ingestor impede repetições).
 * Origem "DEMO" — nunca confundida com marcações reais de equipamento.
 */
import type { PrismaClient } from '../src/generated/prisma/client';
import { addDays, fromLocal, isoDate, todayIn } from '../src/common/time/tz';
import { ingestPunch } from '../src/modules/attendance/ingest';
import { recalculateRange, resolvePlanned, loadScheduleContext, loadHolidays } from '../src/modules/attendance/recalc';

export const DEMO_DAYS = 45;

/** PRNG determinístico (mulberry32). */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

export async function seedDemoActivity(prisma: PrismaClient, companyId: string, now = new Date()) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const tz = company.timezone;
  const today = todayIn(tz, now);
  const from = addDays(today, -DEMO_DAYS);
  const employees = await prisma.employee.findMany({ where: { companyId, isDemo: true, status: 'ACTIVE' }, orderBy: { registration: 'asc' } });
  const ctx = await loadScheduleContext(prisma, employees.map((e) => e.id));
  const holidayOf = await loadHolidays(prisma, companyId, from, today);
  let inserted = 0;

  for (const e of employees) {
    for (let d = from; d <= today; d = addDays(d, 1)) {
      if (d < isoDate(e.admissionDate) || holidayOf(d)) continue;
      const plan = resolvePlanned(ctx.get(e.id), d)?.planned;
      if (!plan || !plan.isWorkday || plan.startMinute === null || plan.endMinute === null) continue;
      const r = rng(hash(`${e.registration}:${d}`));
      const roll = r();
      if (roll < 0.035) continue; // ausência (sem marcações)
      const jitter = () => Math.round(r() * 8) - 4;
      let start = plan.startMinute + jitter();
      let end = plan.endMinute + jitter();
      if (roll < 0.11) start = plan.startMinute + 10 + Math.round(r() * 35); // atraso
      else if (roll > 0.93) end = plan.endMinute + 30 + Math.round(r() * 90); // hora extra
      else if (roll > 0.9) end = plan.endMinute - 30 - Math.round(r() * 60); // saída antecipada
      const minutes: number[] = [start];
      if (plan.breakStartMinute !== null && plan.breakEndMinute !== null) {
        const bs = plan.breakStartMinute + jitter();
        minutes.push(bs, bs + (plan.breakEndMinute - plan.breakStartMinute) + Math.round(r() * 6));
      }
      minutes.push(end);
      if (roll >= 0.035 && roll < 0.06 && minutes.length === 4) minutes.splice(2, 1); // retorno do intervalo não registrado
      for (const m of minutes) {
        const at = fromLocal(d, m, tz);
        if (at > now) continue; // nunca cria marcações no futuro
        const res = await ingestPunch(
          prisma,
          { companyId, source: 'DEMO', externalEmployeeId: e.externalDeviceId, eventTime: at, raw: { demo: true, employeeNo: e.externalDeviceId, time: at.toISOString() } },
          tz,
        );
        if (res.status === 'INSERTED') inserted++;
      }
    }
  }
  await recalculateRange(prisma, companyId, employees.map((e) => e.id), from, today, now);
  console.log(`✔ Marcações de demonstração: ${inserted} novas (últimos ${DEMO_DAYS} dias, origem DEMO)`);
}
