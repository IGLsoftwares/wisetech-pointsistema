import { CalendarRange, CheckCircle2 } from 'lucide-react';
import { useLocation } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { NAV_ITEMS, PLANNED_FEATURES } from '@/lib/navigation';

/**
 * Página informativa para módulos de fases futuras do plano de implementação.
 * Não exibe dados fictícios nem botões sem ação: apenas descreve o escopo previsto.
 */
export function ModulePlannedPage() {
  const { pathname } = useLocation();
  const item = NAV_ITEMS.find((i) => pathname.startsWith(i.path));
  if (!item) return null;
  const features = PLANNED_FEATURES[item.path] ?? [];
  return (
    <>
      <PageHeader title={item.label} description={item.description} actions={<Badge tone="primary">Previsto para a Fase {item.phase}</Badge>} />
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary">
            <item.icon className="size-6" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">Módulo em implementação</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              A estrutura de dados deste módulo já está criada no banco (Fase 1). As telas e regras serão entregues na Fase {item.phase}, conforme o plano de
              implementação. Nenhum dado fictício é exibido aqui.
            </p>
            {features.length > 0 && (
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {features.map((f) => (
                  <li key={f} className="flex gap-2.5 rounded-xl border border-line bg-elevated/40 p-3.5 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-6 flex items-center gap-2 text-xs text-subtle">
              <CalendarRange className="size-3.5" aria-hidden /> Acompanhe o andamento em docs/PLANEJAMENTO.md
            </p>
          </div>
        </div>
      </Card>
    </>
  );
}
