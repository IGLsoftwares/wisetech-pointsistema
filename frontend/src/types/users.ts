import type { RoleCode } from './auth';

export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface SystemUser {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  lockedUntil: string | null;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
  deactivatedAt: string | null;
  role: { id: string; code: RoleCode; name: string };
  activeSessions?: number;
}

export interface RoleWithPermissions {
  id: string;
  code: RoleCode;
  name: string;
  description: string | null;
  users: number;
  permissions: { code: string; module: string; description: string }[];
}

export interface LoginHistoryItem {
  id: string;
  success: boolean;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}
