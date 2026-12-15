import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Power } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Minutes, ReviewBadge, Tabs } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatDateTime, initials } from '@/lib/format';
import { AUDIT_ACTION_LABELS, EMPLOYEE_STATUS, OCCURRENCE_TYPES, TX_TYPES } from '@/lib/labels';
import { fmtDate, todayISO } from '@/lib/time';
import { ApiError } from '@/services/api';
import { employeesService, occurrencesService, schedulesService, timeBankService } from '@/services/modules.service';
import { MonthView } from '../attendance/MonthView';
import { EmployeeFormModal } from './EmployeeForm';

type Tab = 'dados' | 'jornada' | 'marcacoes' | 'frequencia' | 'ocorrencias' | 'banco' | 'historico';
const fmtCpf = (c: string) => c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');

export function EmployeeProfilePage() {
  const { id = '' } = useParams();
  const { user, can } = useAuth();
  const tz = user!.company.timezone;
  const today = todayISO(tz);
  const [tab, setTab] = useState<Tab>('dados');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [editing, setEditing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const q = useQuery({ queryKey: ['employee', id], queryFn: () => employeesService.get(id) });
  const summary = useQuery({ queryKey: ['employee', id, 'summary', month], queryFn: () => employeesService.summary(id, `${month}-01`, today < `${month}-31` ? today : `${month}-31`), enabled: tab === 'frequencia' || tab === 'dados' });
  const occ = useQuery({ queryKey: ['occurrences', 'emp', id], queryFn: () => occurrencesService.list({ employeeId: id, pageSize: 50 }), enabled: tab === 'ocorrencias' });
  const bank = useQuery({ queryKey: ['statement', id], queryFn: () => timeBankService.statement(id, {}), enabled: tab === 'banco' });
  const hist = useQuery({ queryKey: ['employee', id, 'history'], queryFn: () => employeesService.history(id), enabled: tab === 'historico' });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.isError) return <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />;
  const e = q.data!;
  const s = summary.data;

  return (
    <>
      <Link to="/colaboradores" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="size-4" />Colaboradores</Link>
      <Card className="mb-6 p-6">
        <div className="flex flex-wrap items-center gap-5">
          <span className="grid size-16 place-items-center rounded-2xl bg-primary-soft text-xl font-semibold text-primary">{initials(e.fullName)}</span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold tracking-tight">{e.fullName}</h1>
            <p className="text-sm text-muted">Matrícula {e.registration} · {e.position.name} · {e.department.name}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone={EMPLOYEE_STATUS[e.status].tone} dot>{EMPLOYEE_STATUS[e.status].label}</Badge>
              {e.currentSchedule ? <Badge tone="primary">{e.currentSchedule.name}</Badge> : <Badge tone="warning">Sem jornada vigente</Badge>}
              {e.isDemo && <Badge tone="warning">Demonstração</Badge>}
            </div>
          </div>
          {can('employees.write') && (
            <div className="flex gap-2">
              {e.status !== 'INACTIVE' && <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>Editar</Button>}
              <Button variant={e.status === 'INACTIVE' ? 'primary' : 'outline'} icon={<Power className="size-4" />} onClick={() => setToggling(true)}>{e.status === 'INACTIVE' ? 'Reativar' : 'Desativar'}</Button>
            </div>
          )}
        </div>
      </Card>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} items={[{ value: 'dados', label: 'Dados' }, { value: 'jornada', label: 'Jornada' }, { value: 'marcacoes', label: 'Marcações' }, { value: 'frequencia', label: 'Frequência' }, { value: 'ocorrencias', label: 'Ocorrências' }, { value: 'banco', label: 'Banco de horas' }, { value: 'historico', label: 'Histórico' }]} /></div>

      {tab === 'dados' && (
        <Card>
          <dl className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
            {[['CPF', fmtCpf(e.cpf)], ['Matrícula', e.registration], ['E-mail', e.email], ['Telefone', e.phone], ['Cargo', e.position.name], ['Departamento', e.department.name], ['Admissão', fmtDate(e.admissionDate)], ['Desligamento', fmtDate(e.terminationDate)], ['ID no equipamento (Hikvision)', e.externalDeviceId]].map(([k, v]) => (
              <div key={k} className="bg-card px-5 py-4"><dt className="text-xs text-muted">{k}</dt><dd className="mt-1 font-medium">{v || '—'}</dd></div>
            ))}
          </dl>
          {e.administrativeNotes && <p className="border-t border-line px-5 py-4 text-sm text-muted">{e.administrativeNotes}</p>}
        </Card>
      )}

      {tab === 'jornada' && (
        <Card>
          <CardHeader title="Histórico de jornadas" description="Cada vínculo tem data de vigência; a apuração usa a jornada vigente em cada dia." actions={can('schedules.write') && e.status !== 'INACTIVE' && <Button onClick={() => setAssigning(true)}>Alterar jornada</Button>} />
          <Table><THead><tr><Th>Jornada</Th><Th>Vigência</Th><Th>Motivo</Th></tr></THead>
            <TBody>{e.scheduleHistory.map((a) => <Tr key={a.id}><Td className="font-medium">{a.schedule.name}</Td><Td className="tabular">{fmtDate(a.effectiveFrom)} → {a.effectiveTo ? fmtDate(a.effectiveTo) : 'atual'}</Td><Td className="text-muted">{a.reason ?? '—'}</Td></Tr>)}</TBody>
          </Table>
        </Card>
      )}

      {(tab === 'marcacoes' || tab === 'frequencia') && (
        <div className="mb-4 w-48"><Input type="month" label="Mês" value={month} max={today.slice(0, 7)} onChange={(ev) => ev.target.value && setMonth(ev.target.value)} /></div>
      )}
      {tab === 'marcacoes' && <Card><MonthView employeeId={id} month={month} /></Card>}
      {tab === 'frequencia' && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {s ? [['Dias trabalhados', s.workedDays], ['Faltas', s.absentDays], ['Dias com atraso', s.lateDays], ['Registros incompletos', s.incompleteDays]].map(([l, v]) => <Card key={l as string} className="p-4"><p className="text-sm text-muted">{l}</p><p className="tabular mt-1 text-2xl font-semibold">{v}</p></Card>) : null}
          {s ? [['Trabalhado', s.workedMinutes], ['Previsto', s.expectedMinutes], ['Atrasos', s.lateMinutes], ['Horas extras', s.overtimeMinutes]].map(([l, v]) => <Card key={l as string} className="p-4"><p className="text-sm text-muted">{l}</p><p className="mt-1 text-2xl font-semibold"><Minutes value={v as number} /></p></Card>) : <Skeleton className="h-24" />}
          {s && <Card className="p-4"><p className="text-sm text-muted">Saldo do mês</p><p className="mt-1 text-2xl font-semibold"><Minutes value={s.balanceMinutes} signed /></p></Card>}
          {s && <Card className="p-4"><p className="text-sm text-muted">Banco de horas</p><p className="mt-1 text-2xl font-semibold"><Minutes value={s.timeBankBalanceMinutes} signed /></p></Card>}
        </div>
      )}
      {tab === 'ocorrencias' && (
        <Card>
          <Table><THead><tr><Th>Período</Th><Th>Tipo</Th><Th>Origem</Th><Th>Situação</Th></tr></THead>
            <TBody>
              {occ.data?.data.map((o) => <Tr key={o.id}><Td className="tabular">{fmtDate(o.startDate)}{o.endDate !== o.startDate ? ` a ${fmtDate(o.endDate)}` : ''}</Td><Td>{OCCURRENCE_TYPES[o.type]}</Td><Td className="text-muted">{o.origin === 'SYSTEM' ? 'Automática' : 'Manual'}</Td><Td><ReviewBadge status={o.status} /></Td></Tr>)}
              {occ.data && !occ.data.data.length && <tr><td colSpan={4} className="px-5 py-8 text-center text-sm text-muted">Nenhuma ocorrência.</td></tr>}
            </TBody>
          </Table>
        </Card>
      )}
      {tab === 'banco' && (
        <Card>
          <CardHeader title="Extrato do banco de horas" description={bank.data ? <>Saldo atual: <Minutes value={bank.data.closingBalanceMinutes} signed /></> : undefined} />
          <Table><THead><tr><Th>Data</Th><Th>Tipo</Th><Th>Descrição</Th><Th className="text-right">Quantidade</Th><Th className="text-right">Saldo</Th><Th>Responsável</Th></tr></THead>
            <TBody>
              {bank.data?.transactions.map((t) => <Tr key={t.id}><Td className="tabular">{fmtDate(t.date)}</Td><Td>{TX_TYPES[t.type]}</Td><Td className="max-w-80 truncate text-muted">{t.description}</Td><Td className="text-right"><Minutes value={t.minutes} signed /></Td><Td className="text-right"><Minutes value={t.balanceAfter} signed /></Td><Td className="text-muted">{t.responsible}</Td></Tr>)}
              {bank.data && !bank.data.transactions.length && <tr><td colSpan={6} className="px-5 py-8 text-center text-sm text-muted">Nenhuma movimentação.</td></tr>}
            </TBody>
          </Table>
        </Card>
      )}
      {tab === 'historico' && (
        <Card>
          <ul className="divide-y divide-line">
            {hist.data?.map((h) => <li key={h.id} className="px-5 py-3 text-sm"><span className="font-medium">{AUDIT_ACTION_LABELS[h.action] ?? h.action}</span> <span className="text-muted">· {h.user?.name ?? 'Sistema'} · {formatDateTime(h.createdAt, tz)}</span>{h.justification && <p className="mt-0.5 text-muted">{h.justification}</p>}</li>)}
          </ul>
        </Card>
      )}

      <EmployeeFormModal open={editing} onClose={() => setEditing(false)} employee={e} />
      <ToggleModal open={toggling} onClose={() => setToggling(false)} id={id} inactive={e.status === 'INACTIVE'} />
      <AssignModal open={assigning} onClose={() => setAssigning(false)} id={id} />
    </>
  );
}

function ToggleModal({ open, onClose, id, inactive }: { open: boolean; onClose: () => void; id: string; inactive: boolean }) {
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  const qc = useQueryClient();
  const toast = useToast();
  const m = useMutation({
    mutationFn: () => (inactive ? employeesService.reactivate(id, reason) : employeesService.deactivate(id, { reason, terminationDate: date || undefined })),
    onSuccess: () => { toast.success(inactive ? 'Colaborador reativado.' : 'Colaborador desativado.', inactive ? undefined : 'Marcações e histórico foram preservados.'); qc.invalidateQueries({ queryKey: ['employee', id] }); qc.invalidateQueries({ queryKey: ['employees'] }); onClose(); },
    onError: (e) => toast.error('Não foi possível concluir.', e instanceof ApiError ? e.message : undefined),
  });
  return (
    <Modal open={open} onClose={onClose} title={inactive ? 'Reativar colaborador' : 'Desativar colaborador'} size="sm" busy={m.isPending}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button variant={inactive ? 'primary' : 'danger'} loading={m.isPending} disabled={reason.trim().length < 5} onClick={() => m.mutate()}>{inactive ? 'Reativar' : 'Desativar'}</Button></>}>
      <div className="space-y-4">
        {!inactive && <p className="text-sm text-muted">A desativação é lógica: nenhum registro histórico é apagado.</p>}
        {!inactive && <Input type="date" label="Data de desligamento" hint="Padrão: hoje." value={date} onChange={(e) => setDate(e.target.value)} />}
        <Textarea label="Motivo" required rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

function AssignModal({ open, onClose, id }: { open: boolean; onClose: () => void; id: string }) {
  const [scheduleId, setScheduleId] = useState('');
  const [from, setFrom] = useState('');
  const [reason, setReason] = useState('');
  const qc = useQueryClient();
  const toast = useToast();
  const schedules = useQuery({ queryKey: ['schedules'], queryFn: schedulesService.list, enabled: open });
  const m = useMutation({
    mutationFn: () => employeesService.assignSchedule(id, { scheduleId, effectiveFrom: from, reason }),
    onSuccess: () => { toast.success('Jornada alterada.', 'A apuração a partir da vigência foi recalculada.'); qc.invalidateQueries({ queryKey: ['employee', id] }); qc.invalidateQueries({ queryKey: ['month'] }); onClose(); },
    onError: (e) => toast.error('Não foi possível alterar.', e instanceof ApiError ? e.message : undefined),
  });
  return (
    <Modal open={open} onClose={onClose} title="Alterar jornada" size="sm" busy={m.isPending}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={m.isPending} disabled={!scheduleId || !from} onClick={() => m.mutate()}>Salvar</Button></>}>
      <div className="space-y-4">
        <Select label="Nova jornada" required value={scheduleId} onChange={(e) => setScheduleId(e.target.value)}><option value="">Selecione</option>{schedules.data?.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
        <Input type="date" label="Vigência a partir de" required value={from} onChange={(e) => setFrom(e.target.value)} />
        <Textarea label="Motivo" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}
