import { useQuery } from '@tanstack/react-query';
import { BarChart3, FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { DepartmentSelect, EmployeeSelect } from '@/components/shared';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Alert, EmptyState, ErrorState, Spinner } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { fmtDate, hm, signedHm, todayISO } from '@/lib/time';
import { ApiError } from '@/services/api';
import { catalogService, reportsService, schedulesService } from '@/services/modules.service';

const show = (v: unknown, fmt: string | undefined, tz: string) => {
  if (v === null || v === undefined || v === '') return '—';
  if (fmt === 'minutes') return hm(Number(v));
  if (fmt === 'signedMinutes') return signedHm(Number(v));
  if (fmt === 'date') return fmtDate(String(v));
  if (fmt === 'datetime') return formatDateTime(String(v), tz);
  return String(v);
};

export function ReportsPage() {
  const { user } = useAuth();
  const tz = user!.company.timezone;
  const toast = useToast();
  const today = todayISO(tz);
  const [type, setType] = useState('espelho');
  const [f, setF] = useState({ from: `${today.slice(0, 7)}-01`, to: today, employeeId: '', departmentId: '', positionId: '', scheduleId: '' });
  const [run, setRun] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const catalog = useQuery({ queryKey: ['report-catalog'], queryFn: reportsService.catalog });
  const positions = useQuery({ queryKey: ['positions'], queryFn: catalogService.positions });
  const schedules = useQuery({ queryKey: ['schedules'], queryFn: schedulesService.list });
  const preview = useQuery({ queryKey: ['report', type, f, run], queryFn: () => reportsService.preview(type, f), enabled: run > 0, retry: false });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const exp = async (format: 'pdf' | 'xlsx' | 'csv') => {
    setBusy(format);
    try { await reportsService.export(type, { ...f, format }); toast.success('Relatório gerado.', 'A exportação foi registrada na auditoria.'); }
    catch (e) { toast.error('Não foi possível exportar.', e instanceof ApiError ? e.message : undefined); }
    finally { setBusy(null); }
  };
  const p = preview.data;
  return (
    <>
      <PageHeader title="Relatórios" description="Gere, pré-visualize e exporte em PDF, XLSX ou CSV. Cada arquivo traz data de geração, filtros e responsável." />
      <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
        <Card className="h-fit">
          <CardHeader title="Relatório" />
          <ul className="max-h-[420px] overflow-y-auto p-2">
            {catalog.data?.map((r) => (
              <li key={r.type}>
                <button onClick={() => (setType(r.type), setRun(0))} className={cn('w-full rounded-lg px-3 py-2.5 text-left transition-colors', type === r.type ? 'bg-primary-soft' : 'hover:bg-elevated')}>
                  <p className="text-sm font-medium">{r.title}</p><p className="text-xs text-muted">{r.description}</p>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="min-w-0 space-y-6">
          <Card className="p-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Input type="date" label="De" value={f.from} max={f.to} onChange={set('from')} />
              <Input type="date" label="Até" value={f.to} min={f.from} onChange={set('to')} />
              <EmployeeSelect label="Colaborador" includeInactive value={f.employeeId} onChange={set('employeeId')} />
              <DepartmentSelect label="Departamento" value={f.departmentId} onChange={set('departmentId')} />
              <Select label="Cargo" value={f.positionId} onChange={set('positionId')}><option value="">Todos os cargos</option>{positions.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
              <Select label="Jornada" value={f.scheduleId} onChange={set('scheduleId')}><option value="">Todas as jornadas</option>{schedules.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button icon={<BarChart3 className="size-4" />} onClick={() => setRun((n) => n + 1)} loading={preview.isFetching}>Pré-visualizar</Button>
              <Button variant="secondary" icon={<FileText className="size-4" />} loading={busy === 'pdf'} onClick={() => exp('pdf')}>PDF</Button>
              <Button variant="secondary" icon={<FileSpreadsheet className="size-4" />} loading={busy === 'xlsx'} onClick={() => exp('xlsx')}>XLSX</Button>
              <Button variant="secondary" icon={<FileDown className="size-4" />} loading={busy === 'csv'} onClick={() => exp('csv')}>CSV</Button>
            </div>
          </Card>
          <Card>
            {run === 0 ? <EmptyState icon={BarChart3} title="Pré-visualização" description="Escolha os filtros e clique em Pré-visualizar." />
              : preview.isLoading ? <Spinner className="p-6" />
              : preview.isError ? <ErrorState message={(preview.error as Error).message} />
              : p && (
                <div>
                  <div className="border-b border-line px-5 py-4">
                    <p className="text-xs font-medium text-primary">WiseTech Point</p>
                    <h2 className="text-lg font-semibold">{p.title}</h2>
                    <p className="text-xs text-muted">Gerado em {formatDateTime(p.meta.generatedAt, tz)} por {p.meta.generatedBy} · {p.meta.filters.map((x) => `${x.label}: ${x.value}`).join(' · ')}</p>
                  </div>
                  {p.truncated && <Alert tone="info" className="m-4">Pré-visualização limitada a 300 linhas. A exportação contém todos os registros.</Alert>}
                  {!p.sections.some((s) => s.rows.length) && <EmptyState icon={BarChart3} title="Nenhum registro para os filtros informados" />}
                  {p.sections.filter((s) => s.rows.length).map((s, i) => (
                    <div key={i} className="border-b border-line last:border-0">
                      {s.title && <div className="px-5 pt-4"><p className="font-medium">{s.title}</p>{s.subtitle && <p className="text-xs text-muted">{s.subtitle}</p>}</div>}
                      <div className="overflow-x-auto p-2">
                        <table className="w-full text-sm">
                          <thead className="text-xs text-muted"><tr>{p.columns.map((c) => <th key={c.key} className={cn('px-3 py-2 font-medium whitespace-nowrap', c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left')}>{c.label}</th>)}</tr></thead>
                          <tbody className="divide-y divide-line">
                            {s.rows.map((r, j) => <tr key={j}>{p.columns.map((c) => <td key={c.key} className={cn('tabular px-3 py-1.5 whitespace-nowrap', c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : '')}>{show(r[c.key], c.format, tz)}</td>)}</tr>)}
                            {s.totals && <tr className="font-semibold">{p.columns.map((c, k) => <td key={c.key} className={cn('px-3 py-2', c.align === 'right' ? 'text-right' : '')}>{k === 0 ? 'Totais' : s.totals![c.key] !== undefined ? show(s.totals![c.key], c.format, tz) : ''}</td>)}</tr>}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                  {p.meta.notes.length > 0 && <p className="px-5 py-3 text-xs text-subtle">{p.meta.notes.join(' ')}</p>}
                </div>
              )}
          </Card>
        </div>
      </div>
    </>
  );
}
