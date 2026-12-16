import { createBrowserRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router';
import { DEMO } from '@/services/api';
import { PublicOnly, RequireAuth, RequirePermission } from '@/components/layout/RouteGuards';
import { AppLayout } from '@/layouts/AppLayout';
import { NAV_ITEMS } from '@/lib/navigation';
import { AuditPage } from '@/pages/audit/AuditPage';
import { ForceChangePasswordPage } from '@/pages/auth/ForceChangePasswordPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import { SettingsPage } from '@/pages/settings/SettingsPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { EmployeesPage } from '@/pages/employees/EmployeesPage';
import { EmployeeProfilePage } from '@/pages/employees/EmployeeProfilePage';
import { AttendancePage } from '@/pages/attendance/AttendancePage';
import { FrequencyPage } from '@/pages/attendance/FrequencyPage';
import { OccurrencesPage } from '@/pages/occurrences/OccurrencesPage';
import { TimeBankPage } from '@/pages/timebank/TimeBankPage';
import { SchedulesPage } from '@/pages/schedules/SchedulesPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { DevicesPage } from '@/pages/devices/DevicesPage';
import { ImportsPage } from '@/pages/imports/ImportsPage';
import { NotFoundPage, RouteErrorPage } from '@/pages/system/StatusPages';
import { UsersPage } from '@/pages/users/UsersPage';

const PAGES: Record<string, React.ReactNode> = {
  '/dashboard': <DashboardPage />,
  '/colaboradores': <EmployeesPage />,
  '/ponto': <AttendancePage />,
  '/frequencia': <FrequencyPage />,
  '/ocorrencias': <OccurrencesPage />,
  '/banco-de-horas': <TimeBankPage />,
  '/jornadas': <SchedulesPage />,
  '/relatorios': <ReportsPage />,
  '/equipamentos': <DevicesPage />,
  '/importacoes': <ImportsPage />,
  '/usuarios': <UsersPage />,
  '/auditoria': <AuditPage />,
  '/configuracoes': <SettingsPage />,
};

const routes: RouteObject[] = [
  { path: '/login', element: <PublicOnly><LoginPage /></PublicOnly>, errorElement: <RouteErrorPage /> },
  { path: '/recuperar-senha', element: <PublicOnly><ForgotPasswordPage /></PublicOnly>, errorElement: <RouteErrorPage /> },
  { path: '/redefinir-senha', element: <ResetPasswordPage />, errorElement: <RouteErrorPage /> },
  { path: '/alterar-senha', element: <RequireAuth><ForceChangePasswordPage /></RequireAuth>, errorElement: <RouteErrorPage /> },
  {
    path: '/',
    errorElement: <RouteErrorPage />,
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      ...NAV_ITEMS.map((item) => ({
        path: item.path.slice(1),
        element: <RequirePermission permission={item.permission}>{PAGES[item.path]}</RequirePermission>,
      })),
      { path: 'colaboradores/:id', element: <RequirePermission permission="employees.read"><EmployeeProfilePage /></RequirePermission> },
      { path: 'perfil', element: <ProfilePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

/** A demonstração usa navegação em memória (funciona dentro de quadros isolados e em qualquer hospedagem estática). */
export const router = DEMO ? createMemoryRouter(routes, { initialEntries: ['/dashboard'] }) : createBrowserRouter(routes);
