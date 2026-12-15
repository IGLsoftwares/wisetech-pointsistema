import { useQuery } from '@tanstack/react-query';
import { Activity, Building2, CalendarRange, Clock3, Database, ShieldCheck, UserRound } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader } from '@/components/ui/Card';
import { Alert, Skeleton } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime } from '@/lib/format';
import { NAV_ITEMS } from '@/lib/navigation';
import { healthService } from '@/services/system.service';

function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date()));
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/**
 * Dashboard — Fase 1: mostra apenas informações reais disponíveis (sessão, empresa,
 * situação da API e do banco). Os indicadores de frequência chegam na Fase 2.
 */
export function DashboardPage() {
  const { user, can } = useAuth();
  const tz = user!.company.timezone;
  const health = useQuery({ queryKey: ['health'], queryFn: healthService.check, refetchInterval: 30_000 });
  const modules = NAV_ITEMS.filter((i) => can(i.permission));

  const stats = [
    { icon: UserRound, label: 'Perfil de acesso', value: user!.role.name },
    { icon: Building2, label: 'Empresa', value: user!.company.name },
    { icon: Clock3, label: 'Fuso horário', value: tz.replace('_', ' ') },
    { icon: ShieldCheck, label: 'Último acesso', value: formatDateTime(user!.lastLoginAt, tz) },
  ];

  return (
    <>
      <PageHeader title={`${greeting(tz)}, ${user!.name.split(' ')[0]}`} description="Visão geral do WiseTech Point." />

      {user!.company.isDemo && (
        <Alert tone="warning" title="Ambiente de demonstração" className="mb-6">
          Os colaboradores e dados deste ambiente são fictícios. O equipamento Hikvision ainda não foi identificado nem configurado.
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5 transition-transform hover:-translate-y-0.5">
            <div className="flex items-center gap-2 text-sm text-muted">
              <s.icon className="size-4 text-primary" aria-hidden />
              {s.label}
            </div>
            <p className="mt-2 truncate text-base font-semibold" title={s.value}>
              {s.value}
            </p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Indicadores de frequência" description="Presenças, ausências, atrasos, horas e banco de horas" actions={<Badge tone="primary">Fase 2</Badge>} />
          <div className="flex items-start gap-4 p-5 text-sm text-muted">
            <CalendarRange className="mt-0.5 size-5 shrink-0 text-subtle" aria-hidden />
            <p>
              Os indicadores serão calculados a partir das marcações reais, após a entrega do cadastro de colaboradores (Fase 2) e do motor de cálculo de jornada
              (Fase 3). Nenhum número é exibido antes disso para não apresentar dados inexistentes.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title="Situação do sistema" description="Atualizado a cada 30 segundos" />
          <ul className="divide-y divide-line">
            <li className="flex items-center justify-between px-5 py-3.5 text-sm">
              <span className="flex items-center gap-2 text-muted">
                <Activity className="size-4" aria-hidden /> API
              </span>
              {health.isLoading ? (
                <Skeleton className="h-5 w-16" />
              ) : health.isError ? (
                <Badge tone="danger" dot>
                  Indisponível
                </Badge>
              ) : (
                <Badge tone="success" dot>
                  Operacional
                </Badge>
              )}
            </li>
            <li className="flex items-center justify-between px-5 py-3.5 text-sm">
              <span className="flex items-center gap-2 text-muted">
                <Database className="size-4" aria-hidden /> Banco de dados
              </span>
              {health.isLoading ? (
                <Skeleton className="h-5 w-16" />
              ) : health.data?.database === 'up' ? (
                <Badge tone="success" dot>
                  Conectado
                </Badge>
              ) : (
                <Badge tone="danger" dot>
                  Sem conexão
                </Badge>
              )}
            </li>
            <li className="flex items-center justify-between px-5 py-3.5 text-sm">
              <span className="text-muted">Equipamento Hikvision</span>
              <Badge tone="neutral">Não configurado</Badge>
            </li>
            <li className="flex items-center justify-between px-5 py-3.5 text-sm">
              <span className="text-muted">Versão</span>
              <span className="tabular">{health.data?.version ?? '—'}</span>
            </li>
          </ul>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Módulos" description="Disponibilidade conforme o plano de implementação" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>*]:border-b [&>*]:border-line sm:[&>*]:border-r">
          {modules.map((m) => (
            <Link key={m.path} to={m.path} className="group flex items-center gap-3 px-5 py-4 transition-colors hover:bg-elevated/60">
              <m.icon className="size-[18px] text-subtle group-hover:text-primary" aria-hidden />
              <span className="flex-1 text-sm font-medium">{m.label}</span>
              {m.phase <= 1 ? <Badge tone="success">Disponível</Badge> : <Badge tone="neutral">Fase {m.phase}</Badge>}
            </Link>
          ))}
        </div>
      </Card>
    </>
  );
}
