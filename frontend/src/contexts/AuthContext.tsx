import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { configureApi, refreshSession, tokenStore } from '@/services/api';
import { authService } from '@/services/auth.service';
import type { CurrentUser } from '@/types/auth';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthCtx {
  status: Status;
  user: CurrentUser | null;
  login: (email: string, password: string) => Promise<CurrentUser>;
  logout: () => Promise<void>;
  setUser: (u: CurrentUser) => void;
  can: (permission: string) => boolean;
  /** Motivo do último encerramento de sessão (exibido na tela de login). */
  sessionEndedReason: string | null;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [sessionEndedReason, setReason] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const clear = useCallback(
    (reason: string | null) => {
      tokenStore.set(null);
      setUser(null);
      setStatus('anonymous');
      setReason(reason);
      queryClient.clear();
    },
    [queryClient],
  );

  useEffect(() => {
    configureApi({
      onSessionLost: () => clear('Sua sessão foi encerrada. Entre novamente para continuar.'),
      onSessionRefreshed: (body) => {
        const u = (body as { user?: CurrentUser }).user;
        if (u) setUser(u);
      },
    });
    // Restaura a sessão a partir do cookie httpOnly (se existir).
    let cancelled = false;
    refreshSession().then((token) => {
      if (cancelled) return;
      if (!token) {
        setStatus('anonymous');
        return;
      }
      setStatus('authenticated');
    });
    return () => {
      cancelled = true;
    };
  }, [clear]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authService.login(email, password);
    setUser(res.user);
    setReason(null);
    setStatus('authenticated');
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      clear(null);
    }
  }, [clear]);

  const can = useCallback((p: string) => !!user?.permissions.includes(p), [user]);

  const value = useMemo<AuthCtx>(
    () => ({ status: status === 'authenticated' && !user ? 'loading' : status, user, login, logout, setUser, can, sessionEndedReason }),
    [status, user, login, logout, can, sessionEndedReason],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
