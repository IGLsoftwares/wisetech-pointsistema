export type RoleCode = 'ADMIN' | 'RH';

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  role: { code: RoleCode; name: string };
  permissions: string[];
  company: { id: string; name: string; timezone: string; isDemo: boolean };
}

export interface SessionResponse {
  accessToken: string;
  expiresIn: number;
  user: CurrentUser;
}

export interface ActiveSession {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  current?: boolean;
}
