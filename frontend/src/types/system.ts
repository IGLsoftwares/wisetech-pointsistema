export interface AuditLogItem {
  id: string;
  companyId: string | null;
  userId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  justification: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface SettingsResponse {
  company: { id: string; name: string; legalName: string | null; cnpj: string | null; timezone: string; isDemo: boolean; updatedAt: string };
  security: {
    accessTokenTtlSeconds: number;
    refreshTokenTtlDays: number;
    sessionIdleTimeoutMinutes: number;
    loginMaxAttempts: number;
    loginLockMinutes: number;
    passwordResetTtlMinutes: number;
    passwordHash: string;
  };
  timezones: string[];
  labor: { maxWeeklyMinutes: number; minWeeklyRestDays: number; enforcement: 'BLOCK' | 'WARN'; reference: string };
}
