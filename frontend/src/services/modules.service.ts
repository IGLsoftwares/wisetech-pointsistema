import { api, apiDownload, apiUpload } from './api';
import type { Paginated } from '@/types/api';

type Q = Record<string, string | number | boolean | undefined | null>;

export interface Ref { id: string; name: string }
export interface CatalogItem extends Ref { description?: string | null; active: boolean; isSystem: boolean; employees: number }
export interface Employee {
  id: string; fullName: string; cpf: string; registration: string; email: string | null; phone: string | null;
  position: Ref; department: Ref; admissionDate: string; terminationDate: string | null; status: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';
  externalDeviceId: string | null; administrativeNotes: string | null; isDemo: boolean;
  currentSchedule: (Ref & { type: string; effectiveFrom: string }) | null;
  scheduleHistory: { id: string; schedule: Ref; effectiveFrom: string; effectiveTo: string | null; reason: string | null }[];
}
export interface EmployeeSummary {
  workedMinutes: number; expectedMinutes: number; lateMinutes: number; earlyLeaveMinutes: number; overtimeMinutes: number; balanceMinutes: number;
  lateDays: number; absentDays: number; incompleteDays: number; workedDays: number; timeBankBalanceMinutes: number; occurrences: Record<string, number>;
}
export interface ScheduleDay { dayIndex: number; isWorkday: boolean; start: string | null; end: string | null; breakStart: string | null; breakEnd: string | null; expectedMinutes: number }
export interface ScheduleVersion {
  id: string; version: number; effectiveFrom: string; effectiveTo: string | null; weeklyMinutes: number;
  toleranceEntryMinutes: number; toleranceExitMinutes: number; dailyToleranceMinutes: number; minBreakMinutes: number;
  nightStart: string; nightEnd: string; reducedNightHour: boolean; overtimePolicy: string; timeBankEnabled: boolean; timeBankExpirationDays: number | null;
  legalInstrument: string | null; cycleLengthDays: number | null; cycleAnchorDate: string | null; changeReason: string | null; days: ScheduleDay[];
}
export interface Schedule {
  id: string; name: string; description: string | null; type: 'FIXED' | 'ROTATION' | 'FLEXIBLE'; active: boolean;
  employees?: number; versionsCount?: number; current?: ScheduleVersion | null; versions?: ScheduleVersion[];
  labor?: { weeklyMinutes: number; minRestDaysIn7: number; violations: string[] } | null;
}
export interface DayColumns { entry: string | null; breakOut: string | null; breakIn: string | null; exit: string | null; extra: string[]; count: number; origins: string[]; notes: string[]; inProgress: boolean }
export interface AttendanceDay {
  id: string; employeeId: string; date: string; status: string; flags: string[]; expectedMinutes: number; workedMinutes: number; breakMinutes: number;
  lateMinutes: number; earlyLeaveMinutes: number; overtimeMinutes: number; nightMinutes: number; allowanceMinutes: number; balanceMinutes: number;
  columns: DayColumns; employee?: { id: string; fullName: string; registration: string; department: { name: string } };
}
export interface DayDetail {
  employee: { id: string; fullName: string; registration: string }; date: string; timezone: string;
  planned: { isWorkday: boolean; startMinute: number | null; endMinute: number | null; breakStartMinute: number | null; breakEndMinute: number | null; expectedMinutes: number } | null;
  result: (AttendanceDay & { notes: string[] }) | null;
  records: { id: string; recordedAt: string; origin: string; nsr: string | null; disregarded: boolean; device: string | null; rawPayload: unknown; receivedAt: string }[];
  adjustments: { id: string; type: string; punchTime: string | null; minutes: number | null; reason: string; status: string; revokedAt: string | null; createdAt: string; createdBy: string | null; timeRecordId: string | null }[];
}
export interface Occurrence {
  id: string; employeeId: string; type: string; origin: 'SYSTEM' | 'MANUAL'; startDate: string; endDate: string; minutes: number | null; description: string | null;
  status: string; reviewNotes: string | null; reviewedAt: string | null; createdAt: string; createdBy?: string | null; reviewedBy?: string | null;
  employee: { id: string; fullName: string; registration: string; department: { name: string } };
  justifications: { id: string; text: string; attachmentName: string | null; attachmentMime: string | null; attachmentSize: number | null; createdAt: string; createdBy?: string | null }[];
}
export interface OvertimeEntry { id: string; date: string; minutes: number; nightMinutes: number; status: string; destination: string; ratePercent: number | null; notes: string | null; employee: { id: string; fullName: string; registration: string } }
export interface Balance { id: string; fullName: string; registration: string; status: string; department: { name: string }; balanceMinutes: number; creditMinutes: number; debitMinutes: number }
export interface Statement {
  employee: { id: string; fullName: string; registration: string }; openingBalanceMinutes: number; closingBalanceMinutes: number; creditMinutes: number; debitMinutes: number;
  transactions: { id: string; date: string; minutes: number; type: string; origin: string; description: string; balanceAfter: number; responsible: string; reversed: boolean; reversesId: string | null }[];
}
export interface Dashboard {
  period: { from: string; to: string; today: string; timezone: string };
  indicators: { totalEmployees: number; expectedToday: number; presentToday: number; absentToday: number; lateToday: number; onBreak: number; noEntry: number; workedTodayMinutes: number; overtimePeriodMinutes: number; timeBankTotalMinutes: number; pendingOccurrences: number };
  charts: {
    daily: { date: string; expected: number; present: number; absent: number; late: number; rate: number | null; overtimeMinutes: number }[];
    weekly: { period: string; expected: number; present: number; absent: number; late: number; rate: number | null }[];
    monthly: { period: string; expected: number; present: number; absent: number; late: number; rate: number | null }[];
    overtimeByEmployee: { id: string; name: string; minutes: number }[];
    byDepartment: { id: string; name: string; employees: number; rate: number | null; lateDays: number; absentDays: number }[];
  };
  recent: {
    records: { id: string; employee: string; at: string; origin: string }[];
    justifications: { id: string; employee: string; type: string; status: string; at: string }[];
    adminChanges: { id: string; user: string; action: string; entity: string; at: string }[];
    imports: { id: string; fileName: string; status: string; total: number; imported: number; errors: number; at: string }[];
    syncProblems: { device: string; at: string | null; message: string }[];
  };
  devices: { id: string; name: string; manufacturer: string; model: string | null; connector: string; status: string; lastCommunicationAt: string | null; lastSyncAt: string | null; events: number; lastError: string | null; isDemo: boolean }[];
}
export interface ReportMeta { type: string; title: string; description: string }
export interface ReportPreview {
  type: string; title: string; columns: { key: string; label: string; align?: string; format?: string }[];
  sections: { title?: string; subtitle?: string; rows: Record<string, unknown>[]; totals?: Record<string, unknown> }[];
  meta: { company: string; generatedAt: string; generatedBy: string; filters: { label: string; value: string }[]; notes: string[] }; truncated: boolean;
}
export interface ImportJob {
  id: string; fileName: string; fileType: string; status: string; totalRows: number; importedRows: number; ignoredRows: number; errorRows: number; createdAt: string; confirmedAt: string | null;
  headers?: string[]; sample?: Record<string, string>[]; counts?: Record<string, number>; responsible?: string | null; warning?: string | null;
  suggestion?: { employeeColumn: string | null; employeeKey: string; dateColumn: string | null; timeColumn: string | null; dateFormat: string };
}
export interface ImportItem { id: string; rowNumber: number; rawData: Record<string, string>; status: string; errors: string[]; eventTime: string | null; employee: { fullName: string; registration: string } | null }
export interface Device {
  id: string; name: string; manufacturer: string; model: string | null; serialNumber: string | null; connector: string; connectorLabel: string; host: string | null; port: number | null;
  useHttps: boolean; username: string | null; hasPassword: boolean; timezone: string | null; status: string; lastCommunicationAt: string | null; lastSyncAt: string | null; lastError: string | null;
  active: boolean; isDemo: boolean; pushUrl: string | null; events?: number; unmatched?: number; errors?: number;
}

export const catalogService = {
  departments: () => api.get<CatalogItem[]>('/departments'),
  positions: () => api.get<CatalogItem[]>('/positions'),
  create: (kind: 'departments' | 'positions', data: { name: string; description?: string }) => api.post<CatalogItem>(`/${kind}`, data),
  update: (kind: 'departments' | 'positions', id: string, data: { name?: string; active?: boolean }) => api.patch<CatalogItem>(`/${kind}/${id}`, data),
};
export const employeesService = {
  list: (q: Q) => api.get<Paginated<Employee>>('/employees', q),
  get: (id: string) => api.get<Employee>(`/employees/${id}`),
  summary: (id: string, from: string, to: string) => api.get<EmployeeSummary>(`/employees/${id}/summary`, { from, to }),
  history: (id: string) => api.get<{ id: string; action: string; createdAt: string; justification: string | null; before: unknown; after: unknown; user: { name: string } | null }[]>(`/employees/${id}/history`),
  create: (d: Record<string, unknown>) => api.post<Employee>('/employees', d),
  update: (id: string, d: Record<string, unknown>) => api.patch<Employee>(`/employees/${id}`, d),
  deactivate: (id: string, d: { reason: string; terminationDate?: string }) => api.post<Employee>(`/employees/${id}/deactivate`, d),
  reactivate: (id: string, reason: string) => api.post<Employee>(`/employees/${id}/reactivate`, { reason }),
  assignSchedule: (id: string, d: { scheduleId: string; effectiveFrom: string; reason?: string }) => api.post<Employee>(`/employees/${id}/schedule`, d),
};
export const schedulesService = {
  list: () => api.get<Schedule[]>('/schedules'),
  get: (id: string) => api.get<Schedule>(`/schedules/${id}`),
  create: (d: unknown) => api.post<Schedule>('/schedules', d),
  newVersion: (id: string, d: unknown) => api.post<Schedule>(`/schedules/${id}/versions`, d),
  update: (id: string, d: { name?: string; description?: string; active?: boolean }) => api.patch<Schedule>(`/schedules/${id}`, d),
};
export const attendanceService = {
  days: (q: Q) => api.get<Paginated<AttendanceDay>>('/attendance/days', q),
  month: (employeeId: string, month: string) => api.get<{ employee: { fullName: string; registration: string; department: string; position: string }; days: AttendanceDay[]; totals: Record<string, number>; today: string }>('/attendance/month', { employeeId, month }),
  detail: (employeeId: string, date: string) => api.get<DayDetail>(`/attendance/days/${employeeId}/${date}`),
  adjust: (d: Record<string, unknown>) => api.post('/attendance/adjustments', d),
  revoke: (id: string, reason: string) => api.post(`/attendance/adjustments/${id}/revoke`, { reason }),
};
export const dashboardService = { get: (q: Q) => api.get<Dashboard>('/dashboard', q) };
export const occurrencesService = {
  list: (q: Q) => api.get<Paginated<Occurrence> & { counts: Record<string, number> }>('/occurrences', q),
  get: (id: string) => api.get<Occurrence>(`/occurrences/${id}`),
  create: (d: Record<string, unknown>) => api.post<Occurrence>('/occurrences', d),
  justify: (id: string, text: string, file?: File | null) => {
    const f = new FormData();
    f.append('text', text);
    if (file) f.append('file', file);
    return apiUpload(`/occurrences/${id}/justifications`, f);
  },
  attachment: (id: string, jid: string) => apiDownload(`/occurrences/${id}/justifications/${jid}/attachment`),
  review: (id: string, d: Record<string, unknown>) => api.post<Occurrence>(`/occurrences/${id}/review`, d),
};
export const timeBankService = {
  overtime: (q: Q) => api.get<Paginated<OvertimeEntry> & { totals: Record<string, { count: number; minutes: number }> }>('/overtime', q),
  reviewOvertime: (id: string, d: Record<string, unknown>) => api.post(`/overtime/${id}/review`, d),
  balances: (q: Q) => api.get<{ employees: Balance[]; totals: { balanceMinutes: number; positiveMinutes: number; negativeMinutes: number } }>('/time-bank/balances', q),
  statement: (id: string, q: Q) => api.get<Statement>(`/time-bank/${id}/statement`, q),
  create: (d: Record<string, unknown>) => api.post('/time-bank/transactions', d),
  reverse: (id: string, reason: string) => api.post(`/time-bank/transactions/${id}/reverse`, { reason }),
};
export const reportsService = {
  catalog: () => api.get<ReportMeta[]>('/reports'),
  preview: (type: string, q: Q) => api.get<ReportPreview>(`/reports/${type}/preview`, q),
  export: (type: string, q: Q) => apiDownload(`/reports/${type}/export`, q, `relatorio.${q.format}`),
};
export const importsService = {
  list: (q: Q) => api.get<Paginated<ImportJob>>('/imports', q),
  get: (id: string) => api.get<ImportJob>(`/imports/${id}`),
  items: (id: string, q: Q) => api.get<Paginated<ImportItem>>(`/imports/${id}/items`, q),
  upload: (file: File) => {
    const f = new FormData();
    f.append('file', file);
    return apiUpload<ImportJob>('/imports/upload', f);
  },
  validate: (id: string, d: Record<string, unknown>) => api.post<ImportJob>(`/imports/${id}/validate`, d),
  confirm: (id: string) => api.post<ImportJob>(`/imports/${id}/confirm`),
  cancel: (id: string) => api.post(`/imports/${id}/cancel`),
};
export const devicesService = {
  list: () => api.get<Device[]>('/devices'),
  get: (id: string) => api.get<Device>(`/devices/${id}`),
  create: (d: Record<string, unknown>) => api.post<Device>('/devices', d),
  update: (id: string, d: Record<string, unknown>) => api.patch<Device>(`/devices/${id}`, d),
  test: (id: string) => api.post<{ ok: boolean; message: string; info?: Record<string, string> }>(`/devices/${id}/test`),
  sync: (id: string) => api.post<{ status: string; message: string }>(`/devices/${id}/sync`),
  reprocess: (id: string) => api.post<{ pending: number; processed: number; remaining: number }>(`/devices/${id}/reprocess`),
  rotate: (id: string) => api.post<Device>(`/devices/${id}/push-token`),
  events: (id: string, q: Q) => api.get<Paginated<{ id: string; eventTime: string; externalEmployeeId: string | null; externalEventId: string | null; processingStatus: string; processingError: string | null; source: string; employee: { fullName: string } | null }>>(`/devices/${id}/events`, q),
  logs: (id: string) => api.get<{ id: string; startedAt: string; finishedAt: string | null; status: string; received: number; inserted: number; duplicates: number; failed: number; message: string | null }[]>(`/devices/${id}/sync-logs`),
};
export const laborService = {
  update: (d: Record<string, unknown>) => api.put('/settings/labor-rules', d),
};
