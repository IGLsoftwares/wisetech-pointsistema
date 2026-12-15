import { createBrowserRouter, Navigate } from 'react-router';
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
import { DashboardPage } from '@/pages/system/DashboardPage';
import { ModulePlannedPage } from '@/pages/system/ModulePlannedPage';
import { NotFoundPage, RouteErrorPage } from '@/pages/system/StatusPages';
import { UsersPage } from '@/pages/users/UsersPage';

const IMPLEMENTED: Record<string, React.ReactNode> = {
  '/dashboard': <DashboardPage />,
  '/usuarios': <UsersPage />,
  '/auditoria': <AuditPage />,
  '/configuracoes': <SettingsPage />,
};

export const router = createBrowserRouter([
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
        element: <RequirePermission permission={item.permission}>{IMPLEMENTED[item.path] ?? <ModulePlannedPage />}</RequirePermission>,
      })),
      { path: 'perfil', element: <ProfilePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
