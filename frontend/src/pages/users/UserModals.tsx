import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert, ErrorState, Spinner } from '@/components/ui/Feedback';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { PasswordChecklist } from '@/components/ui/PasswordChecklist';
import { useToast } from '@/contexts/ToastContext';
import { describeUserAgent, formatDateTime } from '@/lib/format';
import { LOGIN_REASON_LABELS } from '@/lib/labels';
import {
  createUserSchema,
  editUserSchema,
  resetUserPasswordSchema,
  type CreateUserForm,
  type EditUserForm,
  type ResetUserPasswordForm,
} from '@/schemas/users.schemas';
import { ApiError } from '@/services/api';
import { usersService } from '@/services/users.service';
import type { SystemUser } from '@/types/users';

function applyFieldErrors(e: unknown, setError: (field: never, err: { message: string }) => void) {
  if (e instanceof ApiError) for (const [f, m] of Object.entries(e.fieldErrors)) setError(f as never, { message: m });
}

export function CreateUserModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setErr] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserForm>({ resolver: zodResolver(createUserSchema), defaultValues: { name: '', email: '', roleCode: 'RH', password: '' } });

  useEffect(() => {
    if (open) {
      reset();
      setErr(null);
    }
  }, [open, reset]);

  const onSubmit = handleSubmit(async (d) => {
    setErr(null);
    try {
      await usersService.create(d);
      toast.success('Usuário criado.', 'No primeiro acesso, será exigida a troca da senha temporária.');
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
    } catch (e) {
      applyFieldErrors(e, setError as never);
      setErr(e instanceof ApiError ? e.message : 'Não foi possível criar o usuário.');
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={isSubmitting}
      title="Novo usuário"
      description="Acesso ao sistema para administradores e equipe de RH."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="create-user" loading={isSubmitting}>
            Criar usuário
          </Button>
        </>
      }
    >
      <form id="create-user" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Nome completo" required error={errors.name?.message} {...register('name')} />
        <Input label="E-mail" type="email" required autoComplete="off" error={errors.email?.message} {...register('email')} />
        <Select label="Perfil" required error={errors.roleCode?.message} {...register('roleCode')}>
          <option value="RH">Recursos Humanos — acesso operacional</option>
          <option value="ADMIN">Administrador — acesso completo</option>
        </Select>
        <Input label="Senha temporária" type="password" required autoComplete="new-password" error={errors.password?.message} hint="Informe ao usuário por um canal seguro." {...register('password')} />
        <PasswordChecklist value={watch('password')} />
      </form>
    </Modal>
  );
}

export function EditUserModal({ user, onClose, isSelf }: { user: SystemUser | null; onClose: () => void; isSelf: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setErr] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<EditUserForm>({ resolver: zodResolver(editUserSchema) });

  useEffect(() => {
    if (user) {
      reset({ name: user.name, roleCode: user.role.code, status: user.status, justification: '' });
      setErr(null);
    }
  }, [user, reset]);

  const roleChanged = user && watch('roleCode') !== user.role.code;
  const deactivating = user && watch('status') === 'INACTIVE' && user.status === 'ACTIVE';

  const onSubmit = handleSubmit(async (d) => {
    if (!user) return;
    setErr(null);
    try {
      await usersService.update(user.id, { ...d, justification: d.justification || undefined });
      toast.success('Usuário atualizado.');
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Não foi possível salvar.');
    }
  });

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      busy={isSubmitting}
      title="Editar usuário"
      description={user?.email}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="edit-user" loading={isSubmitting}>
            Salvar alterações
          </Button>
        </>
      }
    >
      <form id="edit-user" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Nome completo" required error={errors.name?.message} {...register('name')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Perfil" disabled={isSelf} hint={isSelf ? 'Você não pode alterar o próprio perfil.' : undefined} {...register('roleCode')}>
            <option value="RH">Recursos Humanos</option>
            <option value="ADMIN">Administrador</option>
          </Select>
          <Select label="Situação" disabled={isSelf} {...register('status')}>
            <option value="ACTIVE">Ativo</option>
            <option value="INACTIVE">Inativo</option>
          </Select>
        </div>
        {(roleChanged || deactivating) && (
          <Alert tone="warning">
            {deactivating ? 'O usuário perderá o acesso imediatamente. Os registros históricos serão preservados.' : 'A alteração de perfil encerra as sessões ativas do usuário.'}
          </Alert>
        )}
        <Textarea label="Justificativa" hint="Registrada na trilha de auditoria." rows={2} {...register('justification')} />
      </form>
    </Modal>
  );
}

export function ResetPasswordModal({ user, onClose }: { user: SystemUser | null; onClose: () => void }) {
  const toast = useToast();
  const [error, setErr] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetUserPasswordForm>({ resolver: zodResolver(resetUserPasswordSchema), defaultValues: { password: '' } });
  useEffect(() => {
    if (user) {
      reset({ password: '' });
      setErr(null);
    }
  }, [user, reset]);

  const onSubmit = handleSubmit(async ({ password }) => {
    if (!user) return;
    try {
      await usersService.resetPassword(user.id, password);
      toast.success('Senha temporária definida.', 'As sessões do usuário foram encerradas e a troca será exigida no próximo acesso.');
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Não foi possível redefinir a senha.');
    }
  });

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      busy={isSubmitting}
      title="Definir senha temporária"
      description={user?.name}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="reset-user-pwd" loading={isSubmitting}>
            Definir senha
          </Button>
        </>
      }
    >
      <form id="reset-user-pwd" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Senha temporária" type="password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
        <PasswordChecklist value={watch('password')} />
      </form>
    </Modal>
  );
}

export function UserDetailsModal({ user, onClose, tz }: { user: SystemUser | null; onClose: () => void; tz: string }) {
  const id = user?.id;
  const sessions = useQuery({ queryKey: ['users', id, 'sessions'], queryFn: () => usersService.sessions(id!), enabled: !!id });
  const history = useQuery({ queryKey: ['users', id, 'history'], queryFn: () => usersService.loginHistory(id!), enabled: !!id });
  const qc = useQueryClient();
  const toast = useToast();
  const revoke = useMutation({
    mutationFn: () => usersService.revokeSessions(id!),
    onSuccess: (r) => {
      toast.success(`${r.revoked} sessão(ões) encerrada(s).`);
      qc.invalidateQueries({ queryKey: ['users', id] });
    },
    onError: (e) => toast.error('Não foi possível encerrar as sessões.', e instanceof ApiError ? e.message : undefined),
  });

  if (!user) return null;
  return (
    <Modal open onClose={onClose} title={user.name} description={user.email} size="lg">
      <div className="flex flex-col gap-6">
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Sessões ativas</h3>
            <Button size="sm" variant="secondary" loading={revoke.isPending} disabled={!sessions.data?.length} onClick={() => revoke.mutate()}>
              Encerrar todas
            </Button>
          </div>
          {sessions.isLoading ? (
            <Spinner />
          ) : sessions.isError ? (
            <ErrorState message={(sessions.error as Error).message} onRetry={() => sessions.refetch()} />
          ) : !sessions.data!.length ? (
            <p className="text-sm text-muted">Nenhuma sessão ativa.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {sessions.data!.map((s) => (
                <li key={s.id} className="px-4 py-2.5 text-sm">
                  <p className="font-medium">{describeUserAgent(s.userAgent)}</p>
                  <p className="text-xs text-muted">
                    IP {s.ipAddress ?? '—'} · última atividade {formatDateTime(s.lastUsedAt, tz)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h3 className="mb-2 text-sm font-semibold">Histórico de login (últimos 50)</h3>
          {history.isLoading ? (
            <Spinner />
          ) : history.isError ? (
            <ErrorState message={(history.error as Error).message} onRetry={() => history.refetch()} />
          ) : !history.data!.length ? (
            <p className="text-sm text-muted">Nenhum acesso registrado.</p>
          ) : (
            <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {history.data!.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  {h.success ? <CheckCircle2 className="size-4 text-success" aria-label="Sucesso" /> : <XCircle className="size-4 text-danger" aria-label="Falha" />}
                  <span className="tabular w-36 shrink-0 text-muted">{formatDateTime(h.createdAt, tz)}</span>
                  <span className="min-w-0 flex-1 truncate">{h.success ? 'Acesso autorizado' : (LOGIN_REASON_LABELS[h.reason ?? ''] ?? h.reason)}</span>
                  <Badge tone="neutral">{h.ipAddress ?? '—'}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
