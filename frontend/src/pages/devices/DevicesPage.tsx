import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Fingerprint, Plus, RefreshCw, RotateCcw, Wifi } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Drawer, Tabs } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert, EmptyState, ErrorState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatDateTime, formatRelative } from '@/lib/format';
import { CONNECTORS, DEVICE_STATUS } from '@/lib/labels';
import { ApiError } from '@/services/api';
import { devicesService, type Device } from '@/services/modules.service';

const EV: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = { PROCESSED: { label: 'Processado', tone: 'success' }, UNMATCHED: { label: 'Sem colaborador', tone: 'warning' }, ERROR: { label: 'Erro', tone: 'danger' }, PENDING: { label: 'Pendente', tone: 'neutral' }, IGNORED: { label: 'Ignorado', tone: 'neutral' } };

export function DevicesPage() {
  const { can } = useAuth();
  const [editing, setEditing] = useState<Device | null | 'new'>(null);
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['devices'], queryFn: devicesService.list });
  return (
    <>
      <PageHeader title="Equipamentos" description="Terminais de ponto e forma de recebimento das marcações. O status só fica “Online” após comunicação real."
        actions={can('devices.manage') && <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Cadastrar equipamento</Button>} />
      <Alert tone="info" className="mb-6" title="Integração Hikvision">
        O modelo e a conectividade do terminal do escritório ainda não foram identificados. Use <strong>ISAPI</strong> quando o servidor estiver na mesma rede do terminal, <strong>Push HTTP</strong> para o terminal enviar os eventos a um servidor na internet, ou <strong>Importações</strong> para arquivos exportados. Pendências em docs/PENDENCIAS.md.
      </Alert>
      {q.isLoading ? <Skeleton className="h-48" /> : q.isError ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> : !q.data!.length ? <Card><EmptyState icon={Fingerprint} title="Nenhum equipamento" /></Card> : (
        <div className="grid gap-6 lg:grid-cols-2">
          {q.data!.map((d) => (
            <Card key={d.id} className={d.active ? 'p-5' : 'p-5 opacity-60'}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 place-items-center rounded-xl bg-elevated text-primary"><Fingerprint className="size-5" /></span>
                  <div><p className="font-semibold">{d.name} {d.isDemo && <Badge tone="warning">Demonstração</Badge>}</p><p className="text-xs text-muted">{d.manufacturer} · {d.model ?? 'modelo não identificado'}{d.serialNumber ? ` · ${d.serialNumber}` : ''}</p></div>
                </div>
                <Badge tone={DEVICE_STATUS[d.status].tone} dot>{DEVICE_STATUS[d.status].label}</Badge>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div className="col-span-2"><dt className="text-xs text-subtle">Conector</dt><dd>{d.connectorLabel}</dd></div>
                <div><dt className="text-xs text-subtle">Última comunicação</dt><dd>{d.lastCommunicationAt ? formatRelative(d.lastCommunicationAt) : '—'}</dd></div>
                <div><dt className="text-xs text-subtle">Eventos</dt><dd className="tabular">{d.events ?? 0}</dd></div>
              </dl>
              {d.lastError && <p className="mt-3 rounded-lg bg-elevated px-3 py-2 text-xs text-muted">{d.lastError}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setOpen(d.id)}>Detalhes e eventos</Button>
                {can('devices.manage') && <Button size="sm" variant="ghost" onClick={() => setEditing(d)}>Editar</Button>}
              </div>
            </Card>
          ))}
        </div>
      )}
      <DeviceForm device={editing} onClose={() => setEditing(null)} />
      <DeviceDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}

function DeviceForm({ device, onClose }: { device: Device | null | 'new'; onClose: () => void }) {
  const isNew = device === 'new';
  const d = device && device !== 'new' ? device : null;
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: '', manufacturer: 'Hikvision', model: '', serialNumber: '', connector: 'MANUAL_IMPORT', host: '', port: '', useHttps: false, username: '', password: '', active: true });
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!device) return;
    setErr(null);
    setF(d ? { name: d.name, manufacturer: d.manufacturer, model: d.model ?? '', serialNumber: d.serialNumber ?? '', connector: d.connector, host: d.host ?? '', port: d.port ? String(d.port) : '', useHttps: d.useHttps, username: d.username ?? '', password: '', active: d.active }
      : { name: '', manufacturer: 'Hikvision', model: '', serialNumber: '', connector: 'MANUAL_IMPORT', host: '', port: '', useHttps: false, username: '', password: '', active: true });
  }, [device, d]);
  const m = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { name: f.name, manufacturer: f.manufacturer || undefined, model: f.model || undefined, serialNumber: f.serialNumber || undefined, connector: f.connector };
      if (f.connector === 'ISAPI') Object.assign(body, { host: f.host, port: f.port ? Number(f.port) : undefined, useHttps: f.useHttps, username: f.username || undefined, ...(f.password ? { password: f.password } : {}) });
      if (!isNew) body.active = f.active;
      return isNew ? devicesService.create(body) : devicesService.update(d!.id, body);
    },
    onSuccess: () => { toast.success('Equipamento salvo.', 'Credenciais ficam criptografadas no servidor.'); qc.invalidateQueries({ queryKey: ['devices'] }); onClose(); },
    onError: (e) => setErr(e instanceof ApiError ? e.message : 'Não foi possível salvar.'),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string; checked?: boolean; type?: string } }) => setF({ ...f, [k]: e.target.type === 'checkbox' ? !!e.target.checked : e.target.value });
  return (
    <Modal open={!!device} onClose={onClose} busy={m.isPending} size="lg" title={isNew ? 'Cadastrar equipamento' : 'Editar equipamento'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={m.isPending} disabled={f.name.trim().length < 2} onClick={() => m.mutate()}>Salvar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {err && <Alert tone="error" className="sm:col-span-2">{err}</Alert>}
        <Input label="Nome" required value={f.name} onChange={set('name')} />
        <Select label="Forma de integração" value={f.connector} onChange={set('connector')}>{Object.entries(CONNECTORS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Input label="Fabricante" value={f.manufacturer} onChange={set('manufacturer')} />
        <Input label="Modelo" value={f.model} onChange={set('model')} hint="Preenchido automaticamente no teste ISAPI." />
        <Input label="Número de série" value={f.serialNumber} onChange={set('serialNumber')} />
        {!isNew && <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={f.active} onChange={set('active')} className="size-4 accent-[var(--wtp-primary)]" />Ativo</label>}
        {f.connector === 'ISAPI' && (<>
          <Input label="IP / host" required value={f.host} onChange={set('host')} placeholder="192.168.0.50" />
          <Input label="Porta" type="number" value={f.port} onChange={set('port')} placeholder={f.useHttps ? '443' : '80'} />
          <Input label="Usuário do equipamento" value={f.username} onChange={set('username')} />
          <Input label="Senha do equipamento" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} hint={d?.hasPassword ? 'Já configurada — preencha só para alterar.' : 'Gravada criptografada; nunca é exibida.'} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.useHttps} onChange={set('useHttps')} className="size-4 accent-[var(--wtp-primary)]" />Usar HTTPS (certificado válido)</label>
        </>)}
        {f.connector === 'PUSH_SDK' && <Alert tone="info" className="sm:col-span-2">Após salvar, o endereço de recebimento aparece em “Detalhes”. Configure-o no equipamento (Rede → Ajuste avançado → HTTP Listening).</Alert>}
        {f.connector === 'HIKCENTRAL_OPENAPI' && <Alert tone="warning" className="sm:col-span-2">Conector ainda não implementado: depende da confirmação de uso do HikCentral e das credenciais de API.</Alert>}
        {f.connector === 'DEMO' && <Alert tone="warning" className="sm:col-span-2">Adaptador de demonstração: gera eventos simulados e nunca representa um equipamento real.</Alert>}
      </div>
    </Modal>
  );
}

function DeviceDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can, user } = useAuth();
  const tz = user!.company.timezone;
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'eventos' | 'sync'>('eventos');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const q = useQuery({ queryKey: ['device', id], queryFn: () => devicesService.get(id!), enabled: !!id });
  const events = useQuery({ queryKey: ['device-events', id, page], queryFn: () => devicesService.events(id!, { page, pageSize: 15 }), enabled: !!id && tab === 'eventos' });
  const logs = useQuery({ queryKey: ['device-logs', id], queryFn: () => devicesService.logs(id!), enabled: !!id && tab === 'sync' });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['device', id] }); qc.invalidateQueries({ queryKey: ['devices'] }); qc.invalidateQueries({ queryKey: ['device-events', id] }); qc.invalidateQueries({ queryKey: ['device-logs', id] }); };
  const err = (e: unknown) => setResult({ ok: false, message: e instanceof ApiError ? e.message : 'Falha.' });
  const test = useMutation({ mutationFn: () => devicesService.test(id!), onSuccess: (r) => { setResult(r); refresh(); }, onError: err });
  const sync = useMutation({ mutationFn: () => devicesService.sync(id!), onSuccess: (r) => { setResult({ ok: true, message: r.message }); refresh(); }, onError: (e) => { err(e); refresh(); } });
  const reprocess = useMutation({ mutationFn: () => devicesService.reprocess(id!), onSuccess: (r) => { setResult({ ok: true, message: `${r.processed} de ${r.pending} evento(s) vinculados; ${r.remaining} ainda sem colaborador.` }); refresh(); }, onError: err });
  const rotate = useMutation({ mutationFn: () => devicesService.rotate(id!), onSuccess: () => { toast.success('Novo endereço gerado.', 'Atualize a configuração no equipamento.'); refresh(); }, onError: err });
  const d = q.data;
  useEffect(() => setResult(null), [id]);
  return (
    <Drawer open={!!id} onClose={onClose} title={d?.name ?? 'Equipamento'} subtitle={d?.connectorLabel} width="max-w-3xl">
      {!d ? <Spinner /> : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge tone={DEVICE_STATUS[d.status].tone} dot>{DEVICE_STATUS[d.status].label}</Badge>
            {!!d.unmatched && <Badge tone="warning">{d.unmatched} evento(s) sem colaborador</Badge>}
            <Badge>Última sincronização: {d.lastSyncAt ? formatDateTime(d.lastSyncAt, tz) : '—'}</Badge>
          </div>
          {can('devices.manage') && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" icon={<Wifi className="size-4" />} loading={test.isPending} onClick={() => test.mutate()}>Testar conexão</Button>
              <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" />} loading={sync.isPending} onClick={() => sync.mutate()}>Sincronizar</Button>
              <Button size="sm" variant="secondary" icon={<RotateCcw className="size-4" />} loading={reprocess.isPending} onClick={() => reprocess.mutate()}>Reprocessar pendentes</Button>
            </div>
          )}
          {result && <Alert tone={result.ok ? 'success' : 'warning'}>{result.message}</Alert>}
          {d.pushUrl && (
            <div className="rounded-xl border border-line p-4 text-sm">
              <p className="font-medium">Endereço de recebimento (push)</p>
              <p className="mt-1 text-xs text-muted">Configure no equipamento. Trate como uma senha: quem tiver o endereço pode enviar eventos.</p>
              <div className="mt-2 flex gap-2"><code className="min-w-0 flex-1 truncate rounded-lg bg-elevated px-3 py-2 text-xs">{d.pushUrl}</code>
                <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={() => navigator.clipboard.writeText(d.pushUrl!).then(() => toast.success('Copiado.'))}>Copiar</Button>
                {can('devices.manage') && <Button size="sm" variant="ghost" loading={rotate.isPending} onClick={() => rotate.mutate()}>Gerar novo</Button>}
              </div>
            </div>
          )}
          <Tabs value={tab} onChange={setTab} items={[{ value: 'eventos', label: 'Eventos recebidos' }, { value: 'sync', label: 'Sincronizações e falhas' }]} />
          {tab === 'eventos' ? (!events.data ? <Spinner /> : !events.data.data.length ? <p className="text-sm text-muted">Nenhum evento recebido deste equipamento.</p> : (
            <>
              <Table><THead><tr><Th>Data e hora</Th><Th>ID no equipamento</Th><Th>Colaborador</Th><Th>Processamento</Th></tr></THead>
                <TBody>{events.data.data.map((e) => <Tr key={e.id}><Td className="tabular">{formatDateTime(e.eventTime, tz)}</Td><Td className="tabular">{e.externalEmployeeId ?? '—'}</Td><Td>{e.employee?.fullName ?? '—'}</Td><Td><Badge tone={EV[e.processingStatus].tone}>{EV[e.processingStatus].label}</Badge></Td></Tr>)}</TBody>
              </Table>
              <Pagination {...events.data.meta} onChange={setPage} />
            </>
          )) : (!logs.data ? <Spinner /> : !logs.data.length ? <p className="text-sm text-muted">Nenhuma sincronização executada.</p> : (
            <ul className="space-y-2">{logs.data.map((l) => <li key={l.id} className="rounded-xl border border-line px-4 py-3 text-sm"><div className="flex items-center justify-between"><span className="tabular">{formatDateTime(l.startedAt, tz)}</span><Badge tone={l.status === 'SUCCESS' ? 'success' : l.status === 'PARTIAL' ? 'warning' : l.status === 'FAILED' ? 'danger' : 'neutral'}>{l.status === 'SUCCESS' ? 'Sucesso' : l.status === 'PARTIAL' ? 'Parcial' : l.status === 'FAILED' ? 'Falhou' : 'Em execução'}</Badge></div><p className="mt-1 text-muted">{l.message}</p></li>)}</ul>
          ))}
        </div>
      )}
    </Drawer>
  );
}
