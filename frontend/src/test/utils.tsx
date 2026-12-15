import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';

export function renderWithProviders(ui: ReactNode, { route = '/' } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

export function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export const adminUser = {
  id: 'u1',
  name: 'Administrador (DEMO)',
  email: 'admin@wisetech.demo',
  mustChangePassword: false,
  lastLoginAt: null,
  role: { code: 'ADMIN', name: 'Administrador' },
  permissions: ['dashboard.view', 'employees.read', 'users.read', 'users.manage', 'audit.read', 'settings.read', 'settings.manage', 'attendance.read'],
  company: { id: 'c1', name: 'Empresa', timezone: 'America/Manaus', isDemo: true },
};
export const rhUser = {
  ...adminUser,
  id: 'u2',
  name: 'Analista RH',
  role: { code: 'RH', name: 'Recursos Humanos' },
  permissions: ['dashboard.view', 'employees.read', 'attendance.read', 'settings.read'],
};
