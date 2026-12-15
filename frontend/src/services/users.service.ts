import { api } from './api';
import type { Paginated } from '@/types/api';
import type { ActiveSession } from '@/types/auth';
import type { LoginHistoryItem, RoleWithPermissions, SystemUser, UserStatus } from '@/types/users';

export interface UsersQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: UserStatus | '';
  roleCode?: string;
}

export const usersService = {
  list: (q: UsersQuery) => api.get<Paginated<SystemUser>>('/users', { ...q }),
  get: (id: string) => api.get<SystemUser>(`/users/${id}`),
  roles: () => api.get<RoleWithPermissions[]>('/users/roles'),
  create: (data: { name: string; email: string; roleCode: string; password: string }) => api.post<SystemUser>('/users', data),
  update: (id: string, data: { name?: string; roleCode?: string; status?: UserStatus; justification?: string }) =>
    api.patch<SystemUser>(`/users/${id}`, data),
  resetPassword: (id: string, password: string) => api.post<{ success: boolean }>(`/users/${id}/reset-password`, { password }),
  unlock: (id: string) => api.post<{ success: boolean }>(`/users/${id}/unlock`),
  sessions: (id: string) => api.get<ActiveSession[]>(`/users/${id}/sessions`),
  revokeSessions: (id: string) => api.delete<{ revoked: number }>(`/users/${id}/sessions`),
  loginHistory: (id: string) => api.get<LoginHistoryItem[]>(`/users/${id}/login-history`),
};
