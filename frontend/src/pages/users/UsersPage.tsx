import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, KeyRound, LockOpen, MoreHorizontal, Pencil, Plus, Search, UserCog } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dropdown, MenuItem } from '@/components/ui/Dropdown';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/cn';
import { formatDateTime, initials } from '@/lib/format';
import { ApiError } from '@/services/api';
import { usersService } from '@/services/users.service';
import type { SystemUser, UserStatus } from '@/types/users';
import { CreateUserModal, EditUserModal, ResetPasswordModal, UserDetailsModal } from './UserModals';

export function UsersPage() {
  const { user: me, can } = useAuth();
  const canManage = can('users.manage');
  const tz = me!.company.timezone;
  const [tab, setTab] = useState<'users' | 'roles'>('users');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<UserStatus | ''>('');
  const [roleCode, setRoleCode] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounce(search.trim(), 300);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SystemUser | null>(null);
  const [resetting, setResetting] = useState<SystemUser | null>(null);
  const [details, setDetails] = useState<SystemUser | null>(null);
  const [unlocking, setUnlocking] = useState<SystemUser | null>(null);

  const qc = useQueryClient();
  const toast = useToast();
  const query = useQuery({
    queryKey: ['users', { debounced, status, roleCode, page }],
    queryFn: () => usersService.list({ search: debounced, status, roleCode, page, pageSize: 10 }),
    placeholderData: (prev) => prev,
  });
  const roles = useQuery({ queryKey: ['roles'], queryFn: usersService.roles, enabled: tab === 'roles' });
  const unlock = useMutation({
    mutationFn: (id: string) => usersService.unlock(id),
    onSuccess: () => {
      toast.success('Usuário desbloqueado.');
      setUnlocking(null);
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e) => toast.error('Não foi possível desbloquear.', e instanceof ApiError ? e.message : undefined),
  });

  const filtersActive = !!(debounced || status || roleCode);

  return (
    <>
      <PageHeader
        title="Usuários"
        description="Pessoas com acesso ao WiseTech Point (administradores e RH)."
        actions={
          canManage && (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Novo usuário
            </Button>
          )
        }
      />

      <div role="tablist" aria-label="Seções de usuários" className="mb-4 inline-flex rounded-xl border border-line bg-card p-1">
        {(
          [
            ['users', 'Usuários'],
            ['roles', 'Perfis e permissões'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn('rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors', tab === key ? 'bg-primary-soft text-fg' : 'text-muted hover:text-fg')}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'users' ? (
        <Card>
          <div className="flex flex-wrap gap-3 border-b border-line p-4">
            <Input
              aria-label="Pesquisar usuários"
              placeholder="Pesquisar por nome ou e-mail"
              icon={<Search />}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              wrapperClassName="min-w-60 flex-1"
            />
            <Select
              aria-label="Filtrar por situação"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as UserStatus | '');
                setPage(1);
              }}
              wrapperClassName="w-44"
            >
              <option value="">Todas as situações</option>
              <option value="ACTIVE">Ativos</option>
              <option value="INACTIVE">Inativos</option>
            </Select>
            <Select
              aria-label="Filtrar por perfil"
              value={roleCode}
              onChange={(e) => {
                setRoleCode(e.target.value);
                setPage(1);
              }}
              wrapperClassName="w-48"
            >
              <option value="">Todos os perfis</option>
              <option value="ADMIN">Administrador</option>
              <option value="RH">Recursos Humanos</option>
            </Select>
          </div>

          {query.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-11" />
              ))}
            </div>
          ) : query.isError ? (
            <ErrorState message={(query.error as Error).message} onRetry={() => query.refetch()} />
          ) : !query.data!.data.length ? (
            <EmptyState
              icon={UserCog}
              title={filtersActive ? 'Nenhum usuário encontrado' : 'Nenhum usuário cadastrado'}
              description={filtersActive ? 'Ajuste a pesquisa ou os filtros.' : undefined}
            />
          ) : (
            <>
              <Table aria-label="Lista de usuários">
                <THead>
                  <tr>
                    <Th>Usuário</Th>
                    <Th>Perfil</Th>
                    <Th>Situação</Th>
                    <Th className="hidden md:table-cell">Último acesso</Th>
                    <Th className="w-12">
                      <span className="sr-only">Ações</span>
                    </Th>
                  </tr>
                </THead>
                <TBody className={cn(query.isFetching && 'opacity-70 transition-opacity')}>
                  {query.data!.data.map((u) => (
                    <Tr key={u.id}>
                      <Td>
                        <div className="flex items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-elevated text-xs font-semibold text-muted">{initials(u.name)}</span>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {u.name}
                              {u.id === me!.id && <span className="ml-1.5 text-xs font-normal text-subtle">(você)</span>}
                            </p>
                            <p className="truncate text-xs text-muted">{u.email}</p>
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <Badge tone={u.role.code === 'ADMIN' ? 'primary' : 'neutral'}>{u.role.name}</Badge>
                      </Td>
                      <Td>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={u.status === 'ACTIVE' ? 'success' : 'neutral'} dot>
                            {u.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
                          </Badge>
                          {u.locked && <Badge tone="danger">Bloqueado</Badge>}
                          {u.mustChangePassword && u.status === 'ACTIVE' && <Badge tone="warning">Troca de senha pendente</Badge>}
                        </div>
                      </Td>
                      <Td className="tabular hidden text-muted md:table-cell">{formatDateTime(u.lastLoginAt, tz)}</Td>
                      <Td>
                        {canManage && (
                          <Dropdown
                            trigger={({ toggle, open }) => (
                              <Button variant="ghost" size="icon" onClick={toggle} aria-expanded={open} aria-label={`Ações para ${u.name}`}>
                                <MoreHorizontal className="size-4" />
                              </Button>
                            )}
                          >
                            {(close) => (
                              <>
                                <MenuItem icon={<Pencil />} onClick={() => (close(), setEditing(u))}>
                                  Editar
                                </MenuItem>
                                <MenuItem icon={<KeyRound />} onClick={() => (close(), setResetting(u))}>
                                  Definir senha temporária
                                </MenuItem>
                                {u.locked && (
                                  <MenuItem icon={<LockOpen />} onClick={() => (close(), setUnlocking(u))}>
                                    Desbloquear
                                  </MenuItem>
                                )}
                                <MenuItem icon={<History />} onClick={() => (close(), setDetails(u))}>
                                  Sessões e histórico de login
                                </MenuItem>
                              </>
                            )}
                          </Dropdown>
                        )}
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
              <Pagination {...query.data!.meta} onChange={setPage} />
            </>
          )}
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {roles.isLoading ? (
            <Skeleton className="h-64" />
          ) : roles.isError ? (
            <Card>
              <ErrorState message={(roles.error as Error).message} onRetry={() => roles.refetch()} />
            </Card>
          ) : (
            roles.data!.map((r) => (
              <Card key={r.id}>
                <CardHeader title={r.name} description={r.description} actions={<Badge>{r.users} usuário(s)</Badge>} />
                <ul className="grid gap-x-4 gap-y-2 p-5 text-sm sm:grid-cols-2">
                  {r.permissions
                    .sort((a, b) => a.module.localeCompare(b.module))
                    .map((p) => (
                      <li key={p.code} className="flex items-start gap-2 text-muted">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                        {p.description}
                      </li>
                    ))}
                </ul>
              </Card>
            ))
          )}
        </div>
      )}

      <CreateUserModal open={creating} onClose={() => setCreating(false)} />
      <EditUserModal user={editing} onClose={() => setEditing(null)} isSelf={editing?.id === me!.id} />
      <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />
      <UserDetailsModal user={details} onClose={() => setDetails(null)} tz={tz} />
      <ConfirmDialog
        open={!!unlocking}
        title="Desbloquear usuário?"
        description={`${unlocking?.name} poderá tentar entrar novamente imediatamente.`}
        confirmLabel="Desbloquear"
        loading={unlock.isPending}
        onClose={() => setUnlocking(null)}
        onConfirm={() => unlocking && unlock.mutate(unlocking.id)}
      />
    </>
  );
}
