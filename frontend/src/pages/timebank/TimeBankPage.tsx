import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Hourglass, Plus, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { DepartmentSelect, Drawer, EmployeeSelect, Minutes, ReviewBadge, StatCard, Tabs } from '@/components/shared';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { TX_TYPES } from '@/lib/labels';
import { fmtDate, hoursLabel, todayISO } from '@/lib/time';
import { ApiError } from '@/services/api';
import { timeBankService, type OvertimeEntry } from '@/services/modules.service';

const DEST: Record<string, string> = { UNDEFINED: '—', PAYROLL: 'Pagamento', TIME_BANK: 'Banco de horas' };

export function TimeBankPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState<'saldos' | 'extras'>('saldos');
  const [departmentId, setDepartmentId] = useState('');
  const [statement, setStatement] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const bal = useQuery({ queryKey: ['balances', departmentId], queryFn: () => timeBankService.balances({ departmentId }), enabled: tab === 'saldos' });
  return (
    <>
      <PageHeader title="Banco de horas" description="Saldos, créditos, débitos e compensações com extrato rastreável. Horas extras só entram no banco após análise e com instrumento aplicável."
        actions={<>{can('timebank.write') && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Lançar movimentação</Button>}</>} />
      <div className="mb-4 flex flex-wrap gap-3"><Tabs value={tab} onChange={setTab} items={[{ value: 'saldos', label: 'Saldos' }, { value: 'extras', label: 'Horas extras' }]} />{tab === 'saldos' && <DepartmentSelect aria-label="Departamento" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} wrapperClassName="w-56" />}</div>
      {tab === 'saldos' ? (
        bal.isLoading ? <Skeleton className="h-96" /> : bal.isError ? <ErrorState message={(bal.error as Error).message} onRetry={() => bal.refetch()} /> : (
          <>
            <div className="mb-6 grid gap-4 sm:grid-cols-3">
              <StatCard label="Saldo total" value={hoursLabel(bal.data!.totals.balanceMinutes)} icon={Hourglass} tone={bal.data!.totals.balanceMinutes < 0 ? 'danger' : 'primary'} />
              <StatCard label="Horas positivas" value={hoursLabel(bal.data!.totals.positiveMinutes)} icon={Hourglass} tone="success" />
              <StatCard label="Horas negativas" value={hoursLabel(bal.data!.totals.negativeMinutes)} icon={Hourglass} tone="danger" />
            </div>
            <Card>
              <Table aria-label="Saldos">
                <THead><tr><Th>Colaborador</Th><Th className="hidden md:table-cell">Departamento</Th><Th className="text-right">Créditos</Th><Th className="text-right">Débitos</Th><Th className="text-right">Saldo atual</Th><Th /></tr></THead>
                <TBody>
                  {bal.data!.employees.map((e) => (
                    <Tr key={e.id}>
                      <Td><p className="font-medium">{e.fullName}</p><p className="text-xs text-muted">{e.registration}</p></Td>
                      <Td className="hidden text-muted md:table-cell">{e.department.name}</Td>
                      <Td className="text-right"><Minutes value={e.creditMinutes} /></Td>
                      <Td className="text-right"><Minutes value={e.debitMinutes} /></Td>
                      <Td className="text-right"><Minutes value={e.balanceMinutes} signed /></Td>
                      <Td className="text-right"><Button size="sm" variant="ghost" onClick={() => setStatement(e.id)}>Extrato</Button></Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </Card>
          </>
        )
      ) : <OvertimeTab />}
      <StatementDrawer employeeId={statement} onClose={() => setStatement(null)} />
      <TransactionModal open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function OvertimeTab() {
  const { can } = useAuth();
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [review, setReview] = useState<OvertimeEntry | null>(null);
  const q = useQuery({ queryKey: ['overtime', status, page], queryFn: () => timeBankService.overtime({ status, page, pageSize: 20 }), placeholderData: (p) => p });
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <Select aria-label="Situação" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} wrapperClassName="w-48"><option value="PENDING">Pendentes</option><option value="APPROVED">Aprovadas</option><option value="REJECTED">Rejeitadas</option><option value="">Todas</option></Select>
        {q.data?.totals && <span className="text-sm text-muted">Total no filtro: {hoursLabel(Object.values(q.data.totals).reduce((s, t) => s + t.minutes, 0))}</span>}
      </div>
      {q.isLoading ? <Spinner className="p-5" /> : !q.data?.data.length ? <EmptyState icon={Hourglass} title="Nenhuma hora extra" /> : (
        <>
          <Table aria-label="Horas extras">
            <THead><tr><Th>Data</Th><Th>Colaborador</Th><Th className="text-right">Horas extras</Th><Th className="text-right">Noturnas</Th><Th>Situação</Th><Th>Destino</Th><Th /></tr></THead>
            <TBody>
              {q.data.data.map((o) => (
                <Tr key={o.id}>
                  <Td className="tabular">{fmtDate(o.date)}</Td>
                  <Td>{o.employee.fullName}</Td>
                  <Td className="text-right"><Minutes value={o.minutes} /></Td>
                  <Td className="text-right"><Minutes value={o.nightMinutes} /></Td>
                  <Td><ReviewBadge status={o.status} /></Td>
                  <Td className="text-muted">{DEST[o.destination]}{o.ratePercent !== null ? ` (+${o.ratePercent}%)` : ''}</Td>
                  <Td className="text-right">{o.status === 'PENDING' && can('timebank.write') && <Button size="sm" variant="secondary" onClick={() => setReview(o)}>Analisar</Button>}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <Pagination {...q.data.meta} onChange={setPage} />
        </>
      )}
      <OvertimeReview entry={review} onClose={() => setReview(null)} />
    </Card>
  );
}

function OvertimeReview({ entry, onClose }: { entry: OvertimeEntry | null; onClose: () => void }) {
  const [decision, setDecision] = useState('APPROVED');
  const [destination, setDestination] = useState('PAYROLL');
  const [rate, setRate] = useState('50');
  const [notes, setNotes] = useState('');
  const toast = useToast();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => timeBankService.reviewOvertime(entry!.id, { decision, destination: decision === 'APPROVED' ? destination : undefined, ratePercent: decision === 'APPROVED' && destination === 'PAYROLL' && rate ? Number(rate) : undefined, notes }),
    onSuccess: () => { toast.success('Análise registrada.'); qc.invalidateQueries({ queryKey: ['overtime'] }); qc.invalidateQueries({ queryKey: ['balances'] }); onClose(); setNotes(''); },
    onError: (e) => toast.error('Não foi possível registrar.', e instanceof ApiError ? e.message : undefined),
  });
  return (
    <Modal open={!!entry} onClose={onClose} title="Analisar hora extra" description={entry ? `${entry.employee.fullName} · ${fmtDate(entry.date)} · ${hoursLabel(entry.minutes)}` : undefined} size="sm" busy={m.isPending}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={m.isPending} disabled={notes.trim().length < 3} onClick={() => m.mutate()}>Registrar</Button></>}>
      <div className="space-y-4">
        <Select label="Decisão" value={decision} onChange={(e) => setDecision(e.target.value)}><option value="APPROVED">Aprovar</option><option value="REJECTED">Rejeitar</option></Select>
        {decision === 'APPROVED' && <Select label="Destino" value={destination} onChange={(e) => setDestination(e.target.value)} hint="Banco de horas só é aceito se a jornada tiver banco habilitado (acordo/instrumento coletivo)."><option value="PAYROLL">Pagamento</option><option value="TIME_BANK">Banco de horas</option></Select>}
        {decision === 'APPROVED' && destination === 'PAYROLL' && <Input type="number" label="Adicional (%)" min={0} max={300} value={rate} onChange={(e) => setRate(e.target.value)} hint="Conforme o instrumento aplicável." />}
        <Textarea label="Parecer" required rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}

function StatementDrawer({ employeeId, onClose }: { employeeId: string | null; onClose: () => void }) {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['statement', employeeId], queryFn: () => timeBankService.statement(employeeId!, {}), enabled: !!employeeId });
  const rev = useMutation({ mutationFn: (id: string) => timeBankService.reverse(id, 'Estorno solicitado pelo RH no extrato'), onSuccess: () => { toast.success('Estorno lançado.', 'A movimentação original foi preservada.'); qc.invalidateQueries({ queryKey: ['statement', employeeId] }); qc.invalidateQueries({ queryKey: ['balances'] }); }, onError: (e) => toast.error('Não foi possível estornar.', e instanceof ApiError ? e.message : undefined) });
  const s = q.data;
  return (
    <Drawer open={!!employeeId} onClose={onClose} title={s ? `Extrato — ${s.employee.fullName}` : 'Extrato'} subtitle={s ? <>Saldo atual: <Minutes value={s.closingBalanceMinutes} signed /></> : undefined} width="max-w-3xl">
      {!s ? <Spinner /> : !s.transactions.length ? <EmptyState icon={Hourglass} title="Nenhuma movimentação" /> : (
        <Table>
          <THead><tr><Th>Data</Th><Th>Tipo</Th><Th>Descrição</Th><Th className="text-right">Qtde.</Th><Th className="text-right">Saldo</Th><Th>Responsável</Th><Th /></tr></THead>
          <TBody>
            {s.transactions.map((t) => (
              <Tr key={t.id}>
                <Td className="tabular">{fmtDate(t.date)}</Td><Td>{TX_TYPES[t.type]}</Td><Td className="max-w-60 text-sm text-muted">{t.description}</Td>
                <Td className="text-right"><Minutes value={t.minutes} signed /></Td><Td className="text-right"><Minutes value={t.balanceAfter} signed /></Td>
                <Td className="text-xs text-muted">{t.responsible}</Td>
                <Td>{can('timebank.write') && t.type !== 'REVERSAL' && !t.reversed ? <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} onClick={() => rev.mutate(t.id)}>Estornar</Button> : t.reversed ? <span className="text-xs text-subtle">Estornada</span> : null}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </Drawer>
  );
}

function TransactionModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const [f, setF] = useState({ employeeId: '', kind: 'CREDIT', date: todayISO(user!.company.timezone), hours: '', minutes: '', description: '' });
  const toast = useToast();
  const qc = useQueryClient();
  const total = Number(f.hours || 0) * 60 + Number(f.minutes || 0);
  const m = useMutation({
    mutationFn: () => timeBankService.create({ employeeId: f.employeeId, kind: f.kind, date: f.date, minutes: total, description: f.description }),
    onSuccess: () => { toast.success('Movimentação lançada.'); qc.invalidateQueries({ queryKey: ['balances'] }); qc.invalidateQueries({ queryKey: ['statement'] }); onClose(); },
    onError: (e) => toast.error('Não foi possível lançar.', e instanceof ApiError ? e.message : undefined),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open={open} onClose={onClose} title="Lançar movimentação" busy={m.isPending}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={m.isPending} disabled={!f.employeeId || total < 1 || f.description.trim().length < 5} onClick={() => m.mutate()}>Lançar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <EmployeeSelect label="Colaborador" required allLabel="Selecione" value={f.employeeId} onChange={set('employeeId')} wrapperClassName="sm:col-span-2" />
        <Select label="Tipo" value={f.kind} onChange={set('kind')}><option value="CREDIT">Crédito</option><option value="DEBIT">Débito</option><option value="COMPENSATION">Compensação (folga)</option><option value="ADJUSTMENT_CREDIT">Ajuste a crédito</option><option value="ADJUSTMENT_DEBIT">Ajuste a débito</option></Select>
        <Input type="date" label="Data" value={f.date} onChange={set('date')} />
        <Input type="number" label="Horas" min={0} value={f.hours} onChange={set('hours')} />
        <Input type="number" label="Minutos" min={0} max={59} value={f.minutes} onChange={set('minutes')} />
        <Textarea label="Descrição" required rows={2} value={f.description} onChange={set('description')} wrapperClassName="sm:col-span-2" hint="Registrada no extrato e na auditoria." />
      </div>
    </Modal>
  );
}
