import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { LogoMark } from '@/components/brand/Logo';
import { useAuth } from '@/contexts/AuthContext';
import { ForbiddenPage } from '@/pages/system/StatusPages';

export function FullScreenLoader() {
  return (
    <div className="grid h-full place-items-center" role="status" aria-label="Carregando">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="size-10 animate-pulse" />
        <span className="text-sm text-muted">Carregando WiseTech Point…</span>
      </div>
    </div>
  );
}

/** Exige sessão autenticada; redireciona para troca de senha quando obrigatória. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user?.mustChangePassword && location.pathname !== '/alterar-senha') return <Navigate to="/alterar-senha" replace />;
  return <>{children}</>;
}

export function PublicOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

/** Esconde a página no front-end; o back-end também recusa a requisição (403). */
export function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { can } = useAuth();
  return can(permission) ? <>{children}</> : <ForbiddenPage />;
}
