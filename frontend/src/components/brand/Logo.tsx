import { cn } from '@/lib/cn';

/** Marca WiseTech Point: relógio estilizado com indicador de presença. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--wtp-primary-strong)" />
      <path d="M16 7.5a8.5 8.5 0 1 0 8.5 8.5" fill="none" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 11v5.2l3.2 2" fill="none" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.5" cy="9" r="2.3" fill="#22C55E" />
    </svg>
  );
}

export function Logo({ collapsed, className }: { collapsed?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)} aria-label="WiseTech Point">
      <LogoMark />
      {!collapsed && (
        <div className="leading-none">
          <span className="block text-[15px] font-semibold tracking-tight">
            WiseTech <span className="font-medium text-muted">Point</span>
          </span>
          <span className="mt-1 block text-[10px] font-medium tracking-[0.14em] text-subtle uppercase">Gestão de ponto</span>
        </div>
      )}
    </div>
  );
}
