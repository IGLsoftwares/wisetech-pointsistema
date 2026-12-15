import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Dropdown } from '@/components/ui/Dropdown';
import { Spinner } from '@/components/ui/Feedback';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';
import { notificationsService } from '@/services/system.service';

const DOT = { INFO: 'bg-primary', SUCCESS: 'bg-success', WARNING: 'bg-warning', ERROR: 'bg-danger' } as const;

export function NotificationsMenu() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ['notifications'], queryFn: notificationsService.list, refetchInterval: 60_000 });
  const markAll = useMutation({ mutationFn: notificationsService.markAllRead, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const markOne = useMutation({ mutationFn: notificationsService.markRead, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const unread = data?.unread ?? 0;

  return (
    <Dropdown
      className="w-[min(360px,calc(100vw-2rem))] p-0"
      trigger={({ toggle, open }) => (
        <button
          onClick={toggle}
          aria-expanded={open}
          aria-label={`Notificações${unread ? ` (${unread} não lidas)` : ''}`}
          className="relative rounded-lg p-2 text-muted transition-colors hover:bg-elevated hover:text-fg"
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="tabular absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-4 font-semibold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">Notificações</p>
            {unread > 0 && (
              <button onClick={() => markAll.mutate()} className="flex items-center gap-1 text-xs text-primary hover:underline">
                <CheckCheck className="size-3.5" /> Marcar todas como lidas
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto p-1.5">
            {isLoading ? (
              <div className="p-4">
                <Spinner />
              </div>
            ) : !data?.items.length ? (
              <p className="px-3 py-8 text-center text-sm text-muted">Nenhuma notificação.</p>
            ) : (
              data.items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    if (!n.readAt) markOne.mutate(n.id);
                    if (n.link) navigate(n.link);
                    close();
                  }}
                  className={cn('flex w-full gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-elevated', !n.readAt && 'bg-elevated/40')}
                >
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-line-strong' : DOT[n.severity])} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{n.title}</span>
                    <span className="mt-0.5 block text-xs text-muted">{n.message}</span>
                    <span className="mt-1 block text-[11px] text-subtle">{formatRelative(n.createdAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </Dropdown>
  );
}
