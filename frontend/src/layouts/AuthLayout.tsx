import { Clock3, ShieldCheck, Fingerprint } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';

/** Layout das telas públicas (login, recuperação de senha). */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden border-r border-line bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage: 'linear-gradient(var(--wtp-line) 1px, transparent 1px), linear-gradient(90deg, var(--wtp-line) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse at 30% 40%, black 20%, transparent 75%)',
          }}
          aria-hidden
        />
        <Logo className="relative" />
        <div className="relative max-w-md">
          <h1 className="text-3xl leading-tight font-semibold tracking-tight">Controle de ponto com precisão, segurança e rastreabilidade.</h1>
          <p className="mt-4 text-muted">Marcações, jornadas, ocorrências e banco de horas em uma plataforma única — com cálculos auditáveis e integração preparada para equipamentos Hikvision.</p>
          <ul className="mt-8 space-y-3 text-sm">
            {[
              { icon: Clock3, text: 'Cálculo de jornada em minutos, sem arredondamentos' },
              { icon: ShieldCheck, text: 'Trilha de auditoria imutável e eventos originais preservados' },
              { icon: Fingerprint, text: 'Integração com terminais de ponto e importação de arquivos' },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-muted">
                <span className="grid size-8 place-items-center rounded-lg border border-line bg-card text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-subtle">© {new Date().getFullYear()} WiseTech · WiseTech Point</p>
      </section>
      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="animate-scale-in w-full max-w-[400px]">
          <Logo className="mb-10 lg:hidden" />
          {children}
        </div>
      </section>
    </div>
  );
}
