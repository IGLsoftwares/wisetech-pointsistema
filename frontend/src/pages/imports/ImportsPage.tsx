import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, FileUp, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Tabs } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Alert, EmptyState, Spinner } from '@/components/ui/Feedback';
import { Select } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { ApiError } from '@/services/api';
import { devicesService, importsService, type ImportJob } from '@/services/modules.service';

const STEPS = ['Arquivo', 'Mapeamento', 'Validação', 'Concluído'];
const ITEM: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' | 'primary' }> = { VALID: { label: 'Válida', tone: 'success' }, DUPLICATE: { label: 'Duplicada', tone: 'warning' }, ERROR: { label: 'Erro', tone: 'danger' }, IMPORTED: { label: 'Importada', tone: 'primary' }, PENDING: { label: 'Pendente', tone: 'neutral' }, IGNORED: { label: 'Ignorada', tone: 'neutral' } };
const STATUS: Record<string, string> = { UPLOADED: 'Enviado', MAPPED: 'Mapeado', VALIDATED: 'Validado', CONFIRMED: 'Concluído', FAILED: 'Falhou', CANCELLED: 'Cancelado' };

export function ImportsPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<'nova' | 'historico'>(can('imports.execute') ? 'nova' : 'historico');
  return (
    <>
      <PageHeader title="Importações" description="Importe marcações de arquivos CSV, TXT (texto delimitado) ou XLSX. Linhas inválidas nunca são importadas." />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={[...(can('imports.execute') ? [{ value: 'nova' as const, label: 'Nova importação' }] : []), { value: 'historico', label: 'Histórico' }]} /></div>
      {tab === 'nova' ? <Wizard onDone={() => setTab('historico')} /> : <History />}
    </>
  );
}

function Wizard({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [job, setJob] = useState<ImportJob | null>(null);
  const [step, setStep] = useState(0);
  const [map, setMap] = useState({ employeeColumn: '', employeeKey: 'EXTERNAL_ID', dateColumn: '', timeColumn: '', dateFormat: 'DMY', deviceId: '' });
  const [itemStatus, setItemStatus] = useState('ERROR');
  const [page, setPage] = useState(1);
  const devices = useQuery({ queryKey: ['devices'], queryFn: devicesService.list });
  const err = (e: unknown) => toast.error('Não foi possível concluir.', e instanceof ApiError ? e.message : undefined);
  const upload = useMutation({ mutationFn: importsService.upload, onSuccess: (j) => { setJob(j); setStep(1); }, onError: err });
  const validate = useMutation({ mutationFn: () => importsService.validate(job!.id, { ...map, timeColumn: map.timeColumn || undefined, deviceId: map.deviceId || undefined }), onSuccess: (j) => { setJob(j); setStep(2); setItemStatus(j.counts?.ERROR ? 'ERROR' : 'VALID'); }, onError: err });
  const confirm = useMutation({ mutationFn: () => importsService.confirm(job!.id), onSuccess: (j) => { setJob(j); setStep(3); qc.invalidateQueries({ queryKey: ['imports'] }); qc.invalidateQueries({ queryKey: ['attendance'] }); toast.success('Importação concluída.'); }, onError: err });
  const items = useQuery({ queryKey: ['import-items', job?.id, itemStatus, page, job?.status], queryFn: () => importsService.items(job!.id, { status: itemStatus, page, pageSize: 10 }), enabled: !!job && step >= 2 });
  useEffect(() => {
    if (job?.suggestion && step === 1) setMap((m) => ({ ...m, employeeColumn: job.suggestion!.employeeColumn ?? '', employeeKey: job.suggestion!.employeeKey, dateColumn: job.suggestion!.dateColumn ?? '', timeColumn: job.suggestion!.timeColumn ?? '' }));
  }, [job, step]);
  const reset = () => { setJob(null); setStep(0); };

  return (
    <Card>
      <ol className="flex flex-wrap gap-2 border-b border-line p-4">
        {STEPS.map((s, i) => <li key={s} className={cn('flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm', i === step ? 'bg-primary-soft font-medium' : i < step ? 'text-fg' : 'text-muted')}><span className="grid size-5 place-items-center rounded-full border border-current text-xs">{i < step ? <Check className="size-3 text-success" aria-hidden /> : i + 1}</span>{s}</li>)}
      </ol>
      <div className="p-5">
        {step === 0 && (
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line-strong px-6 py-14 text-center hover:border-primary">
            {upload.isPending ? <Spinner label="Lendo o arquivo…" /> : <><Upload className="mb-3 size-8 text-primary" /><p className="font-medium">Selecione o arquivo de marcações</p><p className="mt-1 text-sm text-muted">CSV, TXT (separado por ; , | ou tabulação) ou XLSX · até 5 MB · primeira linha com os nomes das colunas</p></>}
            <input type="file" accept=".csv,.txt,.xlsx" className="sr-only" onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
          </label>
        )}
        {step === 1 && job && (
          <div className="space-y-5">
            {job.warning && <Alert tone="warning">{job.warning}</Alert>}
            <p className="text-sm text-muted"><strong className="text-fg">{job.fileName}</strong> · {job.totalRows} linha(s) · colunas: {job.headers?.join(', ')}</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Select label="Coluna do colaborador" value={map.employeeColumn} onChange={(e) => setMap({ ...map, employeeColumn: e.target.value })}><option value="">Selecione</option>{job.headers?.map((h) => <option key={h}>{h}</option>)}</Select>
              <Select label="Essa coluna contém" value={map.employeeKey} onChange={(e) => setMap({ ...map, employeeKey: e.target.value })}><option value="EXTERNAL_ID">ID no equipamento (Hikvision)</option><option value="REGISTRATION">Matrícula</option><option value="CPF">CPF</option></Select>
              <Select label="Equipamento de origem (opcional)" value={map.deviceId} onChange={(e) => setMap({ ...map, deviceId: e.target.value })}><option value="">Não informado</option>{devices.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
              <Select label="Coluna da data" value={map.dateColumn} onChange={(e) => setMap({ ...map, dateColumn: e.target.value })}><option value="">Selecione</option>{job.headers?.map((h) => <option key={h}>{h}</option>)}</Select>
              <Select label="Coluna da hora" value={map.timeColumn} onChange={(e) => setMap({ ...map, timeColumn: e.target.value })} hint="Vazio se data e hora estão na mesma coluna."><option value="">Mesma coluna da data</option>{job.headers?.map((h) => <option key={h}>{h}</option>)}</Select>
              <Select label="Formato da data" value={map.dateFormat} onChange={(e) => setMap({ ...map, dateFormat: e.target.value })}><option value="DMY">DD/MM/AAAA</option><option value="YMD">AAAA-MM-DD</option></Select>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Amostra</p>
              <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full text-sm"><thead className="text-xs text-muted"><tr>{job.headers?.map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead><tbody className="divide-y divide-line">{job.sample?.map((r, i) => <tr key={i}>{job.headers?.map((h) => <td key={h} className="tabular px-3 py-1.5">{r[h]}</td>)}</tr>)}</tbody></table></div>
            </div>
            <div className="flex gap-2"><Button loading={validate.isPending} disabled={!map.employeeColumn || !map.dateColumn} onClick={() => validate.mutate()}>Validar</Button><Button variant="ghost" onClick={() => importsService.cancel(job.id).then(reset)}>Cancelar</Button></div>
          </div>
        )}
        {step >= 2 && job && (
          <div className="space-y-5">
            {step === 3 ? <Alert tone="success" title="Importação concluída">{job.importedRows} marcação(ões) importada(s), {job.ignoredRows} ignorada(s) por duplicidade, {job.errorRows} com erro (não importadas).</Alert>
              : <Alert tone={job.counts?.VALID ? 'info' : 'warning'}>Somente as linhas <strong>válidas</strong> serão importadas. Linhas com erro ou duplicadas são listadas abaixo e não entram no sistema.</Alert>}
            <div className="grid gap-3 sm:grid-cols-4">
              {(['VALID', 'DUPLICATE', 'ERROR', 'IMPORTED'] as const).map((k) => <button key={k} onClick={() => (setItemStatus(k), setPage(1))} className={cn('rounded-xl border p-3 text-left', itemStatus === k ? 'border-primary bg-primary-soft' : 'border-line')}><p className="text-xs text-muted">{ITEM[k].label}s</p><p className="tabular text-2xl font-semibold">{job.counts?.[k] ?? 0}</p></button>)}
            </div>
            {items.data && (items.data.data.length ? (
              <>
                <Table><THead><tr><Th>Linha</Th><Th>Dados</Th><Th>Colaborador</Th><Th>Situação</Th><Th>Inconsistências</Th></tr></THead>
                  <TBody>{items.data.data.map((i) => <Tr key={i.id}><Td className="tabular">{i.rowNumber}</Td><Td className="max-w-60 truncate text-xs text-muted">{Object.values(i.rawData).join(' · ')}</Td><Td>{i.employee?.fullName ?? '—'}</Td><Td><Badge tone={ITEM[i.status].tone}>{ITEM[i.status].label}</Badge></Td><Td className="text-xs text-danger">{i.errors.join(' ')}</Td></Tr>)}</TBody>
                </Table>
                <Pagination {...items.data.meta} onChange={setPage} />
              </>
            ) : <p className="text-sm text-muted">Nenhuma linha nesta categoria.</p>)}
            <div className="flex gap-2">
              {step === 2 && <><Button loading={confirm.isPending} disabled={!job.counts?.VALID} onClick={() => confirm.mutate()} icon={<CheckCircle2 className="size-4" />}>Importar {job.counts?.VALID ?? 0} linha(s) válida(s)</Button><Button variant="ghost" onClick={() => setStep(1)}>Voltar ao mapeamento</Button></>}
              {step === 3 && <><Button onClick={reset}>Nova importação</Button><Button variant="ghost" onClick={onDone}>Ver histórico</Button></>}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function History() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['imports', page], queryFn: () => importsService.list({ page, pageSize: 15 }) });
  return (
    <Card>
      <CardHeader title="Histórico de importações" />
      {!q.data ? <Spinner className="p-5" /> : !q.data.data.length ? <EmptyState icon={FileUp} title="Nenhuma importação realizada" /> : (
        <>
          <Table><THead><tr><Th>Arquivo</Th><Th>Responsável</Th><Th>Data</Th><Th className="text-right">Processadas</Th><Th className="text-right">Importadas</Th><Th className="text-right">Ignoradas</Th><Th className="text-right">Com erro</Th><Th>Situação</Th></tr></THead>
            <TBody>{q.data.data.map((i) => <Tr key={i.id}><Td className="font-medium">{i.fileName}</Td><Td className="text-muted">{i.responsible}</Td><Td className="tabular text-muted">{formatDateTime(i.createdAt, user!.company.timezone)}</Td><Td className="tabular text-right">{i.totalRows}</Td><Td className="tabular text-right">{i.importedRows}</Td><Td className="tabular text-right">{i.ignoredRows}</Td><Td className="tabular text-right">{i.errorRows}</Td><Td><Badge tone={i.status === 'CONFIRMED' ? 'success' : i.status === 'CANCELLED' ? 'neutral' : 'warning'}>{STATUS[i.status]}</Badge></Td></Tr>)}</TBody>
          </Table>
          <Pagination {...q.data.meta} onChange={setPage} />
        </>
      )}
    </Card>
  );
}
