import type { Prisma, PrismaClient } from '../../generated/prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Parâmetros legais da jornada (configuráveis por empresa em system_settings).
 * Padrão alinhado à PEC 221/2019 (fim da escala 6x1): escala 5x2 com dois dias de
 * descanso por semana e carga máxima de 40 horas (42 h no período de transição).
 * Prazos de vigência devem ser confirmados no texto promulgado — por isso são configuráveis.
 */
export interface LaborRules {
  maxWeeklyMinutes: number;
  minWeeklyRestDays: number;
  enforcement: 'BLOCK' | 'WARN';
  reference: string;
}

export const LABOR_RULES_KEY = 'labor.rules';
export const DEFAULT_LABOR_RULES: LaborRules = {
  maxWeeklyMinutes: 40 * 60,
  minWeeklyRestDays: 2,
  enforcement: 'BLOCK',
  reference: 'PEC 221/2019 (fim da escala 6x1): 5x2, dois descansos semanais, 40 h (42 h na transição). Confirmar texto promulgado e datas de vigência.',
};

export async function getLaborRules(db: Db, companyId: string): Promise<LaborRules> {
  const s = await db.systemSetting.findUnique({ where: { companyId_key: { companyId, key: LABOR_RULES_KEY } } });
  return { ...DEFAULT_LABOR_RULES, ...((s?.value as Partial<LaborRules>) ?? {}) };
}

export interface LaborCheck {
  weeklyMinutes: number;
  minRestDaysIn7: number;
  violations: string[];
}

const fmtH = (m: number) => `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;

/**
 * Verifica a jornada contra os parâmetros: carga semanal (média em 7 dias para escalas)
 * e dias de descanso em QUALQUER janela de 7 dias consecutivos.
 */
export function checkLaborRules(type: string, days: { dayIndex: number; isWorkday: boolean; expectedMinutes: number }[], cycleLength: number | null | undefined, rules: LaborRules): LaborCheck {
  const len = type === 'ROTATION' && cycleLength ? cycleLength : 7;
  const pattern = Array.from({ length: len }, (_, i) => days.find((d) => d.dayIndex === i) ?? { isWorkday: false, expectedMinutes: 0 });
  let maxWeek = 0;
  let minRest = 7;
  for (let start = 0; start < len; start++) {
    let minutes = 0;
    let rest = 0;
    for (let k = 0; k < 7; k++) {
      const d = pattern[(start + k) % len];
      if (d.isWorkday && d.expectedMinutes > 0) minutes += d.expectedMinutes;
      else rest++;
    }
    maxWeek = Math.max(maxWeek, minutes);
    minRest = Math.min(minRest, rest);
  }
  const violations: string[] = [];
  if (maxWeek > rules.maxWeeklyMinutes) violations.push(`Carga semanal de ${fmtH(maxWeek)} excede o máximo configurado de ${fmtH(rules.maxWeeklyMinutes)}.`);
  if (minRest < rules.minWeeklyRestDays) violations.push(`Há semanas com apenas ${minRest} dia(s) de descanso; o mínimo configurado é ${rules.minWeeklyRestDays} (escala 5x2).`);
  return { weeklyMinutes: maxWeek, minRestDaysIn7: minRest, violations };
}
