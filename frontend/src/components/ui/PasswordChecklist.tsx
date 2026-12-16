import { Check, Circle } from 'lucide-react';
import { PASSWORD_RULES } from '@/schemas/auth.schemas';
import { cn } from '@/lib/cn';

export function PasswordChecklist({ value }: { value: string }) {
  return (
    <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2" aria-label="Requisitos da senha">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(value);
        return (
          <li key={r.id} className={cn('flex items-center gap-1.5 transition-colors', ok ? 'text-fg [&_svg]:text-success' : 'text-muted')}>
            {ok ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-3" aria-hidden />}
            {r.label}
            <span className="sr-only">{ok ? '(atendido)' : '(pendente)'}</span>
          </li>
        );
      })}
    </ul>
  );
}
