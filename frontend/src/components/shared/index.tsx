import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Select, type SelectProps } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { ATTENDANCE_STATUS, REVIEW_STATUS } from '@/lib/labels';
import { catalogService, employeesService } from '@/services/modules.service';

export function AttendanceBadge({ status, inProgress }: { status: string; inProgress?: boolean }) {
  if (inProgress) return <Badge tone="primary" dot>Em andamento</Badge>;
  const s = ATTENDANCE_STATUS[status] ?? { label: status, tone: 'neutral' as const };
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

export function ReviewBadge({ status }: { status: string }) {
  const s = REVIEW_STATUS[status] ?? { label: status, tone: 'neutral' as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function Minutes({ value, signed }: { value: number | null | undefined; signed?: boolean }) {
  if (value === null || value === undefined) return <span className="text-subtle">—</span>;
  const a = Math.abs(value);
  const t = `${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
  if (!signed) return <span className="tabular">{value < 0 ? '-' : ''}{t}</span>;
  return <span className={cn('tabular font-medium', value === 0 && 'text-muted')}>{value > 0 ? '+' : value < 0 ? '-' : ''}{t}</span>;
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; count?: number }[] }) {
  return (
    <div role="tablist" className="inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-card p-1">
      {items.map((i) => (
        <button key={i.value} role="tab" aria-selected={value === i.value} onClick={() => onChange(i.value)}
          className={cn('flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors', value === i.value ? 'bg-primary-soft text-fg' : 'text-muted hover:text-fg')}>
          {i.label}
          {i.count !== undefined && <span className="tabular rounded-full bg-elevated px-1.5 text-xs text-muted">{i.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Gaveta lateral para detalhes (Esc fecha; foco inicial no painel). */
export function Drawer({ open, onClose, title, subtitle, children, width = 'max-w-2xl' }: { open: boolean; onClose: () => void; title: string; subtitle?: ReactNode; children: ReactNode; width?: string }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    const o = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', k);
      document.body.style.overflow = o;
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="animate-fade-in absolute inset-0 bg-black/50" onClick={onClose} aria-hidden />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className={cn('animate-slide-in relative flex h-full w-full flex-col border-l border-line bg-card shadow-2xl outline-none', width)}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 id={id} className="truncate text-base font-semibold">{title}</h2>
            {subtitle && <div className="mt-0.5 text-sm text-muted">{subtitle}</div>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-subtle hover:bg-elevated hover:text-fg" aria-label="Fechar"><X className="size-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'primary', to }: { label: string; value: ReactNode; hint?: ReactNode; icon: React.ComponentType<{ className?: string }>; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral'; to?: string }) {
  const tones = { primary: 'bg-primary-soft text-primary', success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning', danger: 'bg-danger-soft text-danger', neutral: 'bg-elevated text-muted' };
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', tones[tone])}><Icon className="size-[18px]" /></span>
        {to && <ArrowUpRight className="size-4 text-muted transition-colors group-hover:text-fg" aria-hidden />}
      </div>
      <p className="metric mt-4 text-2xl sm:text-[28px]">{value}</p>
      <p className="mt-1 text-sm font-medium">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </>
  );
  const cls = 'group block rounded-2xl border border-line bg-card p-4 shadow-card transition-colors hover:border-line-strong sm:p-5';
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function EmployeeSelect({ includeInactive, allLabel = 'Todos os colaboradores', ...props }: SelectProps & { includeInactive?: boolean; allLabel?: string | null }) {
  const q = useQuery({ queryKey: ['employee-options', includeInactive], queryFn: () => employeesService.list({ pageSize: 100, status: includeInactive ? undefined : 'ACTIVE' }), staleTime: 60_000 });
  return (
    <Select {...props}>
      {allLabel !== null && <option value="">{allLabel}</option>}
      {q.data?.data.map((e) => <option key={e.id} value={e.id}>{e.fullName} — {e.registration}</option>)}
    </Select>
  );
}

export function DepartmentSelect({ allLabel = 'Todos os departamentos', ...props }: SelectProps & { allLabel?: string | null }) {
  const q = useQuery({ queryKey: ['departments'], queryFn: catalogService.departments, staleTime: 60_000 });
  return (
    <Select {...props}>
      {allLabel !== null && <option value="">{allLabel}</option>}
      {q.data?.filter((d) => d.active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
    </Select>
  );
}

export function ReviewProgress({ counts }: { counts: Record<string, number> }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Object.entries(REVIEW_STATUS).map(([k, v]) => <Badge key={k} tone={v.tone}>{v.label}: {counts[k] ?? 0}</Badge>)}
    </div>
  );
}
