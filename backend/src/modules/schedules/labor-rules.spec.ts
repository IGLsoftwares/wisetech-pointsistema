import { checkLaborRules, DEFAULT_LABOR_RULES } from './labor-rules';

const wd = (i: number, m = 480) => ({ dayIndex: i, isWorkday: true, expectedMinutes: m });
const off = (i: number) => ({ dayIndex: i, isWorkday: false, expectedMinutes: 0 });

describe('regras legais da jornada (5x2)', () => {
  it('5x2 de 8h (40h) atende', () => {
    const r = checkLaborRules('FIXED', [off(0), wd(1), wd(2), wd(3), wd(4), wd(5), off(6)], null, DEFAULT_LABOR_RULES);
    expect(r.violations).toEqual([]);
    expect(r.weeklyMinutes).toBe(2400);
    expect(r.minRestDaysIn7).toBe(2);
  });

  it('escala 6x1 é recusada (um só descanso)', () => {
    const r = checkLaborRules('FIXED', [off(0), wd(1, 440), wd(2, 440), wd(3, 440), wd(4, 440), wd(5, 440), wd(6, 240)], null, DEFAULT_LABOR_RULES);
    expect(r.violations.join(' ')).toMatch(/descanso/);
  });

  it('44h semanais excedem 40h; aceitas se configurado 42h? não (44 > 42)', () => {
    const days = [off(0), wd(1, 528), wd(2, 528), wd(3, 528), wd(4, 528), wd(5, 528), off(6)];
    expect(checkLaborRules('FIXED', days, null, DEFAULT_LABOR_RULES).violations.join(' ')).toMatch(/44h/);
    expect(checkLaborRules('FIXED', days, null, { ...DEFAULT_LABOR_RULES, maxWeeklyMinutes: 42 * 60 }).violations).toHaveLength(1);
  });

  it('42h na transição: aceita quando configurado', () => {
    const days = [off(0), wd(1, 504), wd(2, 504), wd(3, 504), wd(4, 504), wd(5, 504), off(6)];
    expect(checkLaborRules('FIXED', days, null, { ...DEFAULT_LABOR_RULES, maxWeeklyMinutes: 42 * 60 }).violations).toEqual([]);
  });

  it('escala cíclica 12x36 avaliada em qualquer janela de 7 dias', () => {
    const r = checkLaborRules('ROTATION', [wd(0, 660), off(1)], 2, DEFAULT_LABOR_RULES);
    expect(r.minRestDaysIn7).toBe(3);
    expect(r.weeklyMinutes).toBe(660 * 4);
    expect(r.violations.join(' ')).toMatch(/excede/);
  });
});
