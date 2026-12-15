import { fromLocal, toLocal } from '../../../common/time/tz';
import { calculateDay, referenceDateFor } from './calculator';
import type { DayInput, PlannedDay, ScheduleRules } from './types';

const TZ = 'America/Manaus';
const rules: ScheduleRules = {
  toleranceEntryMinutes: 5,
  toleranceExitMinutes: 5,
  dailyToleranceMinutes: 10,
  minBreakMinutes: 60,
  nightStartMinute: 22 * 60,
  nightEndMinute: 5 * 60,
  reducedNightHour: false,
};
const comercial: PlannedDay = { isWorkday: true, startMinute: 480, endMinute: 1020, breakStartMinute: 720, breakEndMinute: 780, expectedMinutes: 480 };
const AFTER = new Date('2030-01-01T00:00:00Z'); // dias já encerrados

let seq = 0;
const p = (date: string, hhmm: string, tz = TZ, plusDays = 0) => {
  const [h, m] = hhmm.split(':').map(Number);
  return { id: `p${++seq}`, at: fromLocal(date, plusDays * 1440 + h * 60 + m, tz), origin: 'DEVICE' };
};
const day = (over: Partial<DayInput>): DayInput => ({ date: '2026-03-02', timezone: TZ, planned: comercial, rules, holiday: null, punches: [], now: AFTER, ...over });

describe('motor de cálculo de jornada', () => {
  it('exemplo da especificação: 08:00–12:00 / 13:00–17:00 → 8h trabalhadas, 1h de intervalo, saldo 0', () => {
    const d = '2026-03-02';
    const r = calculateDay(day({ punches: [p(d, '08:00'), p(d, '12:00'), p(d, '13:00'), p(d, '17:00')] }));
    expect(r.workedMinutes).toBe(480);
    expect(r.breakMinutes).toBe(60);
    expect(r.expectedMinutes).toBe(480);
    expect(r.balanceMinutes).toBe(0);
    expect(r.lateMinutes).toBe(0);
    expect(r.status).toBe('NORMAL');
  });

  it('entrada 08:15 com tolerância de 5 min: atraso de 15 min, marcação original preservada', () => {
    const d = '2026-03-02';
    const punches = [p(d, '08:15'), p(d, '12:00'), p(d, '13:00'), p(d, '17:00')];
    const original = punches[0].at.toISOString();
    const r = calculateDay(day({ punches }));
    expect(r.lateMinutes).toBe(15);
    expect(r.workedMinutes).toBe(465);
    expect(r.balanceMinutes).toBe(-15);
    expect(r.status).toBe('LATE');
    expect(punches[0].at.toISOString()).toBe(original);
    expect(r.punches[0].local).toBe('08:15');
  });

  it('atraso dentro da tolerância não é contado e a variação diária é desconsiderada', () => {
    const d = '2026-03-02';
    const r = calculateDay(day({ punches: [p(d, '08:04'), p(d, '12:00'), p(d, '13:00'), p(d, '17:02')] }));
    expect(r.lateMinutes).toBe(0);
    expect(r.balanceMinutes).toBe(0);
    expect(r.status).toBe('NORMAL');
  });

  it('hora extra acima da tolerância diária', () => {
    const d = '2026-03-02';
    const r = calculateDay(day({ punches: [p(d, '08:00'), p(d, '12:00'), p(d, '13:00'), p(d, '18:30')] }));
    expect(r.overtimeMinutes).toBe(90);
    expect(r.status).toBe('OVERTIME');
  });

  it('saída antecipada', () => {
    const d = '2026-03-02';
    const r = calculateDay(day({ punches: [p(d, '08:00'), p(d, '12:00'), p(d, '13:00'), p(d, '16:00')] }));
    expect(r.earlyLeaveMinutes).toBe(60);
    expect(r.balanceMinutes).toBe(-60);
    expect(r.status).toBe('EARLY_LEAVE');
  });

  it('marcação ausente / intervalo incompleto: dia incompleto, sem saldo inventado', () => {
    const d = '2026-03-02';
    const r = calculateDay(day({ punches: [p(d, '08:00'), p(d, '12:00'), p(d, '13:00')] }));
    expect(r.status).toBe('INCOMPLETE');
    expect(r.workedMinutes).toBe(240);
    expect(r.balanceMinutes).toBe(0);
    expect(r.notes.join(' ')).toMatch(/ímpar/);
  });

  it('marcação duplicada é desconsiderada no cálculo e continua listada', () => {
    const d = '2026-03-02';
    const r = calculateDay(day({ punches: [p(d, '08:00'), p(d, '08:00'), p(d, '12:00'), p(d, '13:00'), p(d, '17:00')] }));
    expect(r.ignoredDuplicates).toBe(1);
    expect(r.workedMinutes).toBe(480);
    expect(r.punches.filter((x) => x.duplicateOf)).toHaveLength(1);
  });

  it('sem marcações em dia útil encerrado: falta (sem classificar como injustificada)', () => {
    const r = calculateDay(day({ punches: [] }));
    expect(r.status).toBe('ABSENT');
    expect(r.balanceMinutes).toBe(-480);
  });

  it('dia em andamento não gera falta nem débito antes do fim do expediente', () => {
    const r = calculateDay(day({ punches: [p('2026-03-02', '08:00')], now: fromLocal('2026-03-02', 600, TZ) }));
    expect(r.inProgress).toBe(true);
    expect(r.status).not.toBe('INCOMPLETE');
    expect(r.balanceMinutes).toBe(0);
  });

  it('abono cobre a ausência', () => {
    const r = calculateDay(day({ punches: [], allowanceMinutes: 480 }));
    expect(r.balanceMinutes).toBe(0);
    expect(r.status).toBe('NORMAL');
  });

  it('feriado: previsto zero; trabalho no feriado vira hora extra', () => {
    const d = '2026-04-21';
    const semTrabalho = calculateDay(day({ date: d, holiday: { name: 'Tiradentes' } }));
    expect(semTrabalho.status).toBe('HOLIDAY');
    expect(semTrabalho.balanceMinutes).toBe(0);
    const comTrabalho = calculateDay(day({ date: d, holiday: { name: 'Tiradentes' }, punches: [p(d, '09:00'), p(d, '13:00')] }));
    expect(comTrabalho.expectedMinutes).toBe(0);
    expect(comTrabalho.overtimeMinutes).toBe(240);
  });

  it('folga: previsto zero e status de folga', () => {
    const r = calculateDay(day({ date: '2026-03-01', planned: { isWorkday: false, startMinute: null, endMinute: null, breakStartMinute: null, breakEndMinute: null, expectedMinutes: 0 } }));
    expect(r.status).toBe('DAY_OFF');
    expect(r.balanceMinutes).toBe(0);
  });

  describe('jornada noturna e virada de dia', () => {
    const noturna: PlannedDay = { isWorkday: true, startMinute: 22 * 60, endMinute: 6 * 60, breakStartMinute: null, breakEndMinute: null, expectedMinutes: 480 };
    const nightRules = { ...rules, minBreakMinutes: 0 };

    it('22:00 → 06:00 do dia seguinte: 8h trabalhadas, 7h noturnas, saldo 0', () => {
      const d = '2026-03-02';
      const r = calculateDay(day({ planned: noturna, rules: nightRules, punches: [p(d, '22:00'), p(d, '06:00', TZ, 1)] }));
      expect(r.workedMinutes).toBe(480);
      expect(r.nightMinutes).toBe(420);
      expect(r.balanceMinutes).toBe(0);
      expect(r.punches[1].local).toBe('06:00 (+1)');
    });

    it('hora noturna reduzida (52min30s) quando configurada', () => {
      const d = '2026-03-02';
      const r = calculateDay(day({ planned: noturna, rules: { ...nightRules, reducedNightHour: true }, punches: [p(d, '22:00'), p(d, '06:00', TZ, 1)] }));
      expect(r.workedMinutes).toBe(480 + 60); // 420 min noturnos valem 480
    });

    it('saída após a meia-noite pertence ao dia de início da jornada', () => {
      const plannedOf = () => noturna;
      expect(referenceDateFor(fromLocal('2026-03-03', 6 * 60 + 2, TZ), TZ, plannedOf)).toBe('2026-03-02');
      expect(referenceDateFor(fromLocal('2026-03-03', 22 * 60, TZ), TZ, plannedOf)).toBe('2026-03-03');
      // jornada diurna: sem deslocamento
      expect(referenceDateFor(fromLocal('2026-03-03', 60, TZ), TZ, () => comercial)).toBe('2026-03-03');
    });

    it('expediente diurno estendido após a meia-noite conta as horas reais', () => {
      const d = '2026-03-02';
      const r = calculateDay(day({ punches: [p(d, '08:00'), p(d, '12:00'), p(d, '13:00'), p(d, '01:00', TZ, 1)] }));
      expect(r.workedMinutes).toBe(4 * 60 + 12 * 60);
      expect(r.nightMinutes).toBe(180);
    });
  });

  describe('horário de verão (fuso com DST)', () => {
    const SP = 'America/Sao_Paulo';
    const noturna: PlannedDay = { isWorkday: true, startMinute: 22 * 60, endMinute: 6 * 60, breakStartMinute: null, breakEndMinute: null, expectedMinutes: 480 };

    it('início do horário de verão (04/11/2018): turno 22:00–06:00 tem 7h reais', () => {
      const d = '2018-11-03';
      const r = calculateDay(day({ date: d, timezone: SP, planned: noturna, rules: { ...rules, minBreakMinutes: 0 }, punches: [p(d, '22:00', SP), p(d, '06:00', SP, 1)] }));
      expect(r.workedMinutes).toBe(420);
      expect(r.balanceMinutes).toBe(-60);
    });

    it('fim do horário de verão (17/02/2019): turno 22:00–06:00 tem 9h reais', () => {
      const d = '2019-02-16';
      const r = calculateDay(day({ date: d, timezone: SP, planned: noturna, rules: { ...rules, minBreakMinutes: 0 }, punches: [p(d, '22:00', SP), p(d, '06:00', SP, 1)] }));
      expect(r.workedMinutes).toBe(540);
      expect(r.overtimeMinutes).toBe(60);
    });

    it('conversão local ↔ UTC em Manaus (UTC−4, sem horário de verão)', () => {
      expect(fromLocal('2026-03-02', 480, TZ).toISOString()).toBe('2026-03-02T12:00:00.000Z');
      expect(toLocal(new Date('2026-03-02T12:00:00Z'), TZ)).toMatchObject({ date: '2026-03-02', minutes: 480 });
    });
  });

  it('intervalo inferior ao mínimo da jornada fica pendente de análise', () => {
    const d = '2026-03-02';
    const r = calculateDay(day({ punches: [p(d, '08:00'), p(d, '12:00'), p(d, '12:20'), p(d, '16:20')] }));
    expect(r.status).toBe('PENDING_REVIEW');
    expect(r.breakMinutes).toBe(20);
  });
});
