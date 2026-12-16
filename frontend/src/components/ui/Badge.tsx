import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-elevated text-muted border-line [--dot:var(--wtp-muted)]',
  primary: 'bg-primary-soft text-fg border-transparent [--dot:var(--wtp-primary)]',
  success: 'bg-success-soft text-fg border-transparent [--dot:var(--wtp-success)]',
  warning: 'bg-warning-soft text-fg border-transparent [--dot:var(--wtp-warning)]',
  danger: 'bg-danger-soft text-fg border-transparent [--dot:var(--wtp-danger)]',
};

export function Badge({ tone = 'neutral', children, dot = tone !== 'neutral', className }: { tone?: BadgeTone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap', TONES[tone], className)}>
      {dot && <span className="size-1.5 shrink-0 rounded-full bg-[var(--dot)]" aria-hidden />}
      {children}
    </span>
  );
}
