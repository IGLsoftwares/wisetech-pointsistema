/** Tipos do motor de cálculo de jornada. Todas as durações em MINUTOS inteiros. */

export type DayStatus =
  | 'NORMAL'
  | 'LATE'
  | 'ABSENT'
  | 'INCOMPLETE'
  | 'EARLY_LEAVE'
  | 'OVERTIME'
  | 'PENDING_REVIEW'
  | 'DAY_OFF'
  | 'HOLIDAY';

/** Regras vigentes da jornada (versão aplicável à data). */
export interface ScheduleRules {
  toleranceEntryMinutes: number;
  toleranceExitMinutes: number;
  dailyToleranceMinutes: number;
  minBreakMinutes: number;
  nightStartMinute: number; // ex.: 1320 (22:00)
  nightEndMinute: number; // ex.: 300 (05:00)
  reducedNightHour: boolean;
}

/** Horário previsto do dia. end < start indica virada de dia. */
export interface PlannedDay {
  isWorkday: boolean;
  startMinute: number | null;
  endMinute: number | null;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
  expectedMinutes: number;
}

export interface Punch {
  id: string;
  at: Date; // instante UTC
  origin: string;
}

export interface DayInput {
  date: string; // AAAA-MM-DD (dia de referência)
  timezone: string;
  planned: PlannedDay | null; // null = sem jornada vinculada
  rules: ScheduleRules;
  holiday: { name: string } | null;
  punches: Punch[]; // já sem as desconsideradas e com as incluídas por ajuste
  allowanceMinutes?: number; // abonos aprovados
  /** Instante de referência para dias em andamento (padrão: agora). */
  now?: Date;
}

export interface ConsideredPunch {
  id: string;
  at: string; // ISO
  local: string; // HH:MM
  origin: string;
  role: 'IN' | 'OUT';
  duplicateOf?: string;
}

export interface DayResult {
  date: string;
  status: DayStatus;
  flags: DayStatus[];
  expectedMinutes: number;
  workedMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  nightMinutes: number;
  allowanceMinutes: number;
  balanceMinutes: number;
  punches: ConsideredPunch[];
  ignoredDuplicates: number;
  inProgress: boolean;
  notes: string[];
}
