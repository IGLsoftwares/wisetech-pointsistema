import { api, tokenStore } from './api';
import type { ActiveSession, CurrentUser, SessionResponse } from '@/types/auth';

export const authService = {
  async login(email: string, password: string): Promise<SessionResponse> {
    const res = await api.post<SessionResponse>('/auth/login', { email, password }, { skipAuthRetry: true });
    tokenStore.set(res.accessToken);
    return res;
  },
  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout', undefined, { skipAuthRetry: true });
    } finally {
      tokenStore.set(null);
    }
  },
  me: () => api.get<CurrentUser>('/auth/me'),
  forgotPassword: (email: string) => api.post<{ message: string }>('/auth/forgot-password', { email }, { skipAuthRetry: true }),
  resetPassword: (token: string, password: string) =>
    api.post<{ message: string }>('/auth/reset-password', { token, password }, { skipAuthRetry: true }),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<CurrentUser>('/auth/change-password', { currentPassword, newPassword }),
  sessions: () => api.get<ActiveSession[]>('/auth/sessions'),
  revokeSession: (id: string) => api.delete<{ revoked: boolean; current: boolean }>(`/auth/sessions/${id}`),
  revokeOtherSessions: () => api.delete<{ revoked: number }>('/auth/sessions'),
};
