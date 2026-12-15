import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Laptop, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ChangePasswordForm } from '@/components/forms/ChangePasswordForm';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { describeUserAgent, formatDateTime, formatRelative, initials } from '@/lib/format';
import { ApiError } from '@/services/api';
import { authService } from '@/services/auth.service';

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const tz = user!.company.timezone;
  const [confirmOthers, setConfirmOthers] = useState(false);

  const sessions = useQuery({ queryKey: ['my-sessions'], queryFn: authService.sessions });
  const revoke = useMutation({
    mutationFn: authService.revokeSession,
    onSuccess: async (r) => {
      if (r.current) {
        await logout();
        navigate('/login', { replace: true });
        return;
      }
      toast.success('Sessão encerrada.');
      qc.invalidateQueries({ queryKey: ['my-sessions'] });
    },
    onError: (e) => toast.error('Não foi possível encerrar a sessão.', e instanceof ApiError ? e.message : undefined),
  });
  const revokeOthers = useMutation({
    mutationFn: authService.revokeOtherSessions,
    onSuccess: (r) => {
      toast.success(r.revoked ? `${r.revoked} sessão(ões) encerrada(s).` : 'Não havia outras sessões ativas.');
      setConfirmOthers(false);
      qc.invalidateQueries({ queryKey: ['my-sessions'] });
    },
    onError: (e) => toast.error('Não foi possível encerrar as sessões.', e instanceof ApiError ? e.message : undefined),
  });

  return (
    <>
      <PageHeader title="Meu perfil e segurança" description="Seus dados de acesso, senha e sessões ativas." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-lg font-semibold text-primary">{initials(user!.name)}</span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{user!.name}</p>
              <p className="truncate text-sm text-muted">{user!.email}</p>
              <Badge tone="primary" className="mt-2">
                {user!.role.name}
              </Badge>
            </div>
          </div>
          <dl className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Empresa</dt>
              <dd className="truncate text-right">{user!.company.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Último acesso</dt>
              <dd className="tabular">{formatDateTime(user!.lastLoginAt, tz)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Permissões</dt>
              <dd>{user!.permissions.length}</dd>
            </div>
          </dl>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Alterar senha" description="Ao alterar a senha, suas outras sessões serão encerradas." />
          <div className="max-w-md p-5">
            <ChangePasswordForm
              onChanged={(u) => {
                setUser(u);
                toast.success('Senha alterada com sucesso.', 'As demais sessões foram encerradas.');
                qc.invalidateQueries({ queryKey: ['my-sessions'] });
              }}
            />
          </div>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader
            title="Sessões ativas"
            description="Dispositivos conectados à sua conta."
            actions={
              <Button variant="secondary" size="sm" icon={<LogOut className="size-4" />} onClick={() => setConfirmOthers(true)}>
                Encerrar outras sessões
              </Button>
            }
          />
          {sessions.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : sessions.isError ? (
            <ErrorState message={(sessions.error as Error).message} onRetry={() => sessions.refetch()} />
          ) : (
            <ul className="divide-y divide-line">
              {sessions.data!.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                  <Laptop className="size-5 text-subtle" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {describeUserAgent(s.userAgent)}
                      {s.current && <Badge tone="success">Esta sessão</Badge>}
                    </p>
                    <p className="text-xs text-muted">
                      IP {s.ipAddress ?? '—'} · iniciada em {formatDateTime(s.createdAt, tz)} · ativa {formatRelative(s.lastUsedAt)}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" loading={revoke.isPending && revoke.variables === s.id} onClick={() => revoke.mutate(s.id)}>
                    {s.current ? 'Sair' : 'Encerrar'}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <ConfirmDialog
        open={confirmOthers}
        title="Encerrar outras sessões?"
        description="Todos os outros dispositivos conectados à sua conta serão desconectados imediatamente."
        confirmLabel="Encerrar sessões"
        tone="danger"
        loading={revokeOthers.isPending}
        onClose={() => setConfirmOthers(false)}
        onConfirm={() => revokeOthers.mutate()}
      />
    </>
  );
}
