import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, ShieldCheck } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/cn';
import { describeUserAgent, formatDateTime } from '@/lib/format';
import { AUDIT_ACTION_LABELS, ENTITY_LABELS } from '@/lib/labels';
import { auditService } from '@/services/system.service';
import type { AuditLogItem } from '@/types/system';

function tone(action: string): BadgeTone {
  if (/FAILED|LOCKED|REUSE|REJECT|DEACTIVATE/.test(action)) return 'danger';
  if (/PERMISSION|SETTINGS|PASSWORD|ADJUST/.test(action)) return 'warning';
  if (/CREATE|APPROVE|LOGIN$/.test(action)) return 'success';
  return 'neutral';
}

/** Converte AAAA-MM-DD do filtro para o início/fim do dia (horário local do navegador). */
const dayStart = (d: string) => (d ? new Date(`${d}T00:00:00`).toISOString() : undefined);
const dayEnd = (d: string) => (d ? new Date(`${d}T23:59:59.999`).toISOString() : undefined);

function Diff({ row }: { row: AuditLogItem }) {
  const before = (row.before ?? {}) as Record<string, unknown>;
  const after = (row.after ?? {}) as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).filter(
    (k) => !['updatedAt', 'createdAt'].includes(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]),
  );
  const show = (v: unknown) => (v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  return (
    <div className="grid gap-4 text-xs lg:grid-cols-[1fr_auto]">
      {keys.length ? (
        <table className="w-full">
          <thead className="text-subtle">
            <tr>
              <th className="py-1 pr-4 text-left font-medium">Campo</th>
              <th className="py-1 pr-4 text-left font-medium">Valor anterior</th>
              <th className="py-1 text-left font-medium">Novo valor</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k} className="align-top">
                <td className="py-1 pr-4 font-medium">{k}</td>
                <td className="py-1 pr-4 break-all text-muted line-through decoration-danger/60">{show(before[k])}</td>
                <td className="py-1 break-all text-fg">{show(after[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-muted">Sem alteração de valores registrada para esta ação.</p>
      )}
      <dl className="space-y-1 text-muted lg:min-w-64">
        {row.justification && (
          <div>
            <dt className="inline text-subtle">Justificativa: </dt>
            <dd className="inline text-fg">{row.justification}</dd>
          </div>
        )}
        <div>
          <dt className="inline text-subtle">IP: </dt>
          <dd className="inline">{row.ipAddress ?? '—'}</dd>
        </div>
        <div>
          <dt className="inline text-subtle">Dispositivo: </dt>
          <dd className="inline">{describeUserAgent(row.userAgent)}</dd>
        </div>
        <div>
          <dt className="inline text-subtle">Registro: </dt>
          <dd className="inline font-mono break-all">{row.entityId ?? '—'}</dd>
        </div>
      </dl>
    </div>
  );
}

export function AuditPage() {
  const { user } = useAuth();
  const tz = user!.company.timezone;
  const [filters, setFilters] = useState({ action: '', entity: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const facets = useQuery({ queryKey: ['audit-facets'], queryFn: auditService.facets });
  const query = useQuery({
    queryKey: ['audit', filters, page],
    queryFn: () => auditService.list({ ...filters, from: dayStart(filters.from), to: dayEnd(filters.to), page, pageSize: 20 }),
    placeholderData: (p) => p,
  });
  const set = (k: keyof typeof filters, v: string) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  };
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <>
      <PageHeader
        title="Auditoria"
        description="Trilha imutável de ações realizadas no sistema. Os registros não podem ser editados nem excluídos."
        actions={
          <Badge tone="success" dot>
            Protegida contra alteração
          </Badge>
        }
      />
      <Card>
        <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto]">
          <Select aria-label="Filtrar por ação" value={filters.action} onChange={(e) => set('action', e.target.value)}>
            <option value="">Todas as ações</option>
            {facets.data?.actions.map((a) => (
              <option key={a} value={a}>
                {AUDIT_ACTION_LABELS[a] ?? a}
              </option>
            ))}
          </Select>
          <Select aria-label="Filtrar por registro" value={filters.entity} onChange={(e) => set('entity', e.target.value)}>
            <option value="">Todos os registros</option>
            {facets.data?.entities.map((a) => (
              <option key={a} value={a}>
                {ENTITY_LABELS[a] ?? a}
              </option>
            ))}
          </Select>
          <Input type="date" aria-label="Data inicial" value={filters.from} max={filters.to || undefined} onChange={(e) => set('from', e.target.value)} />
          <Input type="date" aria-label="Data final" value={filters.to} min={filters.from || undefined} onChange={(e) => set('to', e.target.value)} />
          <Button variant="ghost" disabled={!hasFilters} onClick={() => (setFilters({ action: '', entity: '', from: '', to: '' }), setPage(1))}>
            Limpar filtros
          </Button>
        </div>
        {query.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState message={(query.error as Error).message} onRetry={() => query.refetch()} />
        ) : !query.data!.data.length ? (
          <EmptyState icon={ShieldCheck} title="Nenhum registro encontrado" description={hasFilters ? 'Ajuste os filtros para ampliar a busca.' : undefined} />
        ) : (
          <>
            <Table aria-label="Trilha de auditoria">
              <THead>
                <tr>
                  <Th className="w-8">
                    <span className="sr-only">Detalhes</span>
                  </Th>
                  <Th>Data e hora</Th>
                  <Th>Usuário</Th>
                  <Th>Ação</Th>
                  <Th className="hidden md:table-cell">Registro afetado</Th>
                </tr>
              </THead>
              <TBody className={cn(query.isFetching && 'opacity-70')}>
                {query.data!.data.map((row) => (
                  <Fragment key={row.id}>
                    <Tr className="cursor-pointer" onClick={() => setOpen(open === row.id ? null : row.id)}>
                      <Td className="pr-0">
                        <button aria-label={open === row.id ? 'Ocultar detalhes' : 'Ver detalhes'} aria-expanded={open === row.id} className="text-subtle">
                          {open === row.id ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </button>
                      </Td>
                      <Td className="tabular whitespace-nowrap text-muted">{formatDateTime(row.createdAt, tz)}</Td>
                      <Td>
                        <p className="font-medium">{row.user?.name ?? 'Sistema'}</p>
                        <p className="text-xs text-muted">{row.user?.email}</p>
                      </Td>
                      <Td>
                        <Badge tone={tone(row.action)}>{AUDIT_ACTION_LABELS[row.action] ?? row.action}</Badge>
                      </Td>
                      <Td className="hidden text-muted md:table-cell">{ENTITY_LABELS[row.entity] ?? row.entity}</Td>
                    </Tr>
                    {open === row.id && (
                      <tr className="bg-elevated/40">
                        <td colSpan={5} className="px-5 py-4">
                          <Diff row={row} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </TBody>
            </Table>
            <Pagination {...query.data!.meta} onChange={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
