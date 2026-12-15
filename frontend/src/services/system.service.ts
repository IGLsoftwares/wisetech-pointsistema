import { api } from './api';
import type { Paginated } from '@/types/api';
import type { AuditLogItem, NotificationItem, SettingsResponse } from '@/types/system';

export interface AuditQuery {
  page?: number;
  pageSize?: number;
  action?: string;
  entity?: string;
  userId?: string;
  from?: string;
  to?: string;
}

export const auditService = {
  list: (q: AuditQuery) => api.get<Paginated<AuditLogItem>>('/audit-logs', { ...q }),
  facets: () => api.get<{ actions: string[]; entities: string[] }>('/audit-logs/facets'),
};

export const notificationsService = {
  list: () => api.get<{ items: NotificationItem[]; unread: number }>('/notifications'),
  markRead: (id: string) => api.patch<NotificationItem>(`/notifications/${id}/read`),
  markAllRead: () => api.post<{ updated: number }>('/notifications/read-all'),
};

export const settingsService = {
  get: () => api.get<SettingsResponse>('/settings'),
  updateCompany: (data: { name?: string; legalName?: string; cnpj?: string; timezone?: string; justification?: string }) =>
    api.put<SettingsResponse['company']>('/settings/company', data),
};

export const healthService = {
  check: () => api.get<{ status: string; database: string; time: string; version: string }>('/health'),
};
