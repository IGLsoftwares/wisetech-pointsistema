import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Download, Paperclip, Plus } from 'lucide-react';
import { useState } from 'react';
import { Drawer, EmployeeSelect, Minutes, ReviewBadge, Tabs } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert, EmptyState, ErrorState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { OCCURRENCE_TYPES } from '@/lib/labels';
import { fmtDate } from '@/lib/time';
import { ApiError } from '@/services/api';
import { occurrencesService } from '@/services/modules.service';

const FINAL_TYPES = ['JUSTIFIED_ABSENCE', 'UNJUSTIFIED_ABSENCE', 'MEDICAL_CERTIFICATE', 'AUTHORIZED_DAY_OFF', 'PARTIAL_ABSENCE'];

export function OccurrencesPage() {
  const { can } = useAuth();
  const [status, setStatus] = useState<'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | ''>('PENDING');
  const [type, setType] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['occurrences', status, type, employeeId, page], queryFn: () => occurrencesService.list({ status, type, employeeId, page, pageSize: 20 }), placeholderData: (p) => p });
  const c = q.data?.counts ?? {};
  return (
    <>
      <PageHeader title="Faltas e atrasos" description="Ocorrências detectadas automaticamente e registradas pelo RH. Nenhuma falta é considerada injustificada antes da análise."
        actions={can('absences.write') && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Registrar ocorrência</Button>} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Tabs value={status} onChange={(v) => (setStatus(v), setPage(1))} items={[{ value: 'PENDING', label: 'Pendentes', count: c.PENDING ?? 0 }, { value: 'IN_REVIEW', label: 'Em análise', count: c.IN_REVIEW ?? 0 }, { value: 'APPROVED', label: 'Aprovadas', count: c.APPROVED ?? 0 }, { value: 'REJECTED', label: 'Rejeitadas', count: c.REJECTED ?? 0 }, { value: '', label: 'Todas' }]} />
        <Select aria-label="Tipo" value={type} onChange={(e) => (setType(e.target.value), setPage(1))} wrapperClassName="w-56"><option value="">Todos os tipos</option>{Object.entries(OCCURRENCE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <EmployeeSelect aria-label="Colaborador" value={employeeId} onChange={(e) => (setEmployeeId(e.target.value), setPage(1))} wrapperClassName="w-72" />
      </div>
      <Card>
        {q.isLoading ? <div className="space-y-2 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
          : q.isError ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
          : !q.data!.data.length ? <EmptyState icon={ClipboardList} title="Nenhuma ocorrência" description="Não há ocorrências com estes filtros." />
          : (<>
            <Table aria-label="Ocorrências">
              <THead><tr><Th>Data</Th><Th>Colaborador</Th><Th>Tipo</Th><Th className="text-right">Minutos</Th><Th className="hidden md:table-cell">Origem</Th><Th>Situação</Th><Th className="hidden lg:table-cell">Justificativas</Th></tr></THead>
              <TBody className={cn(q.isFetching && 'opacity-70')}>
                {q.data!.data.map((o) => (
                  <Tr key={o.id} className="cursor-pointer" onClick={() => setOpen(o.id)}>
                    <Td className="tabular whitespace-nowrap">{fmtDate(o.startDate)}{o.endDate !== o.startDate ? ` a ${fmtDate(o.endDate)}` : ''}</Td>
                    <Td><p className="font-medium">{o.employee.fullName}</p><p className="text-xs text-muted">{o.employee.department.name}</p></Td>
                    <Td>{OCCURRENCE_TYPES[o.type]}</Td>
                    <Td className="text-right"><Minutes value={o.minutes} /></Td>
                    <Td className="hidden md:table-cell"><Badge>{o.origin === 'SYSTEM' ? 'Automática' : 'Manual'}</Badge></Td>
                    <Td><ReviewBadge status={o.status} /></Td>
                    <Td className="hidden lg:table-cell">{o.justifications.length ? <span className="inline-flex items-center gap-1 text-sm"><Paperclip className="size-3.5" />{o.justifications.length}</span> : <span className="text-subtle">—</span>}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <Pagination {...q.data!.meta} onChange={setPage} />
          </>)}
      </Card>
      <OccurrenceDrawer id={open} onClose={() => setOpen(null)} />
      <CreateOccurrence open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function OccurrenceDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can, user } = useAuth();
  const tz = user!.company.timezone;
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['occurrence', id], queryFn: () => occurrencesService.get(id!), enabled: !!id });
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED' | 'IN_REVIEW'>('APPROVED');
  const [finalType, setFinalType] = useState('');
  const [allowance, setAllowance] = useState(false);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['occurrence', id] }); qc.invalidateQueries({ queryKey: ['occurrences'] }); };
  const justify = useMutation({ mutationFn: () => occurrencesService.justify(id!, text, file), onSuccess: () => { setText(''); setFile(null); toast.success('Justificativa registrada.'); refresh(); }, onError: (e) => toast.error('Não foi possível enviar.', e instanceof ApiError ? e.message : undefined) });
  const review = useMutation({ mutationFn: () => occurrencesService.review(id!, { decision, finalType: finalType || undefined, allowance, notes }), onSuccess: () => { toast.success('Análise registrada.'); setNotes(''); setErr(null); refresh(); qc.invalidateQueries({ queryKey: ['attendance'] }); }, onError: (e) => setErr(e instanceof ApiError ? e.message : 'Não foi possível registrar.') });
  const o = q.data;
  const closed = o?.status === 'APPROVED' || o?.status === 'REJECTED';
  return (
    <Drawer open={!!id} onClose={onClose} title={o ? OCCURRENCE_TYPES[o.type] : 'Ocorrência'} subtitle={o ? `${o.employee.fullName} · ${fmtDate(o.startDate)}${o.endDate !== o.startDate ? ` a ${fmtDate(o.endDate)}` : ''}` : undefined}>
      {!o ? <Spinner /> : q.isError ? <ErrorState message={(q.error as Error).message} /> : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2"><ReviewBadge status={o.status} /><Badge>{o.origin === 'SYSTEM' ? 'Detectada automaticamente' : `Registrada por ${o.createdBy ?? '—'}`}</Badge>{o.minutes ? <Badge>{o.minutes} min</Badge> : null}</div>
          {o.description && <p className="text-sm text-muted">{o.description}</p>}
          {o.reviewNotes && <Alert tone={o.status === 'APPROVED' ? 'success' : 'info'} title={`Parecer${o.reviewedBy ? ` de ${o.reviewedBy}` : ''}`}>{o.reviewNotes}</Alert>}
          <section>
            <h3 className="mb-2 text-sm font-semibold">Justificativas</h3>
            {!o.justifications.length ? <p className="text-sm text-muted">Nenhuma justificativa registrada.</p> : (
              <ul className="space-y-2">
                {o.justifications.map((j) => (
                  <li key={j.id} className="rounded-xl border border-line px-4 py-3 text-sm">
                    <p>{j.text}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-subtle">
                      <span>{j.createdBy} · {formatDateTime(j.createdAt, tz)}</span>
                      {j.attachmentName && (can('documents.read')
                        ? <Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} onClick={() => occurrencesService.attachment(o.id, j.id).catch((e) => toast.error('Não foi possível baixar.', e instanceof ApiError ? e.message : undefined))}>{j.attachmentName}</Button>
                        : <span>Anexo protegido</span>)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {!closed && can('absences.write') && (
            <form className="space-y-3 rounded-xl border border-line p-4" onSubmit={(e) => (e.preventDefault(), justify.mutate())}>
              <h3 className="text-sm font-semibold">Adicionar justificativa</h3>
              <Textarea aria-label="Justificativa" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Descreva o motivo apresentado" />
              <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-elevated file:px-3 file:py-1.5 file:text-fg" />
              <p className="text-xs text-subtle">PDF, JPG ou PNG, até 5 MB. O anexo fica protegido e todo acesso é auditado.</p>
              <Button type="submit" size="sm" loading={justify.isPending} disabled={text.trim().length < 5}>Enviar justificativa</Button>
            </form>
          )}
          {!closed && can('absences.review') && (
            <form className="space-y-3 rounded-xl border border-line p-4" onSubmit={(e) => (e.preventDefault(), review.mutate())}>
              <h3 className="text-sm font-semibold">Análise</h3>
              {err && <Alert tone="error">{err}</Alert>}
              <div className="grid gap-3 sm:grid-cols-2">
                <Select label="Decisão" value={decision} onChange={(e) => setDecision(e.target.value as typeof decision)}><option value="APPROVED">Aprovar</option><option value="REJECTED">Rejeitar</option><option value="IN_REVIEW">Manter em análise</option></Select>
                {(o.type === 'ABSENCE' || decision === 'APPROVED') && (
                  <Select label="Classificação final" value={finalType} onChange={(e) => setFinalType(e.target.value)} hint={o.type === 'ABSENCE' ? 'Obrigatória para aprovar uma falta.' : undefined}>
                    <option value="">{o.type === 'ABSENCE' ? 'Selecione' : 'Manter tipo atual'}</option>
                    {FINAL_TYPES.map((t) => <option key={t} value={t}>{OCCURRENCE_TYPES[t]}</option>)}
                  </Select>
                )}
              </div>
              {decision === 'APPROVED' && finalType !== 'UNJUSTIFIED_ABSENCE' && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allowance} onChange={(e) => setAllowance(e.target.checked)} className="size-4 accent-[var(--wtp-primary)]" />Abonar os minutos no cálculo da jornada</label>
              )}
              <Textarea label="Parecer" required rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              <Button type="submit" size="sm" loading={review.isPending} disabled={notes.trim().length < 3}>Registrar análise</Button>
            </form>
          )}
        </div>
      )}
    </Drawer>
  );
}

function CreateOccurrence({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [f, setF] = useState({ employeeId: '', type: 'MEDICAL_CERTIFICATE', startDate: '', endDate: '', minutes: '', description: '' });
  const toast = useToast();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => occurrencesService.create({ ...f, endDate: f.endDate || f.startDate, minutes: f.minutes ? Number(f.minutes) : undefined }),
    onSuccess: () => { toast.success('Ocorrência registrada.', 'Ela fica pendente de análise.'); qc.invalidateQueries({ queryKey: ['occurrences'] }); onClose(); setF({ employeeId: '', type: 'MEDICAL_CERTIFICATE', startDate: '', endDate: '', minutes: '', description: '' }); },
    onError: (e) => toast.error('Não foi possível registrar.', e instanceof ApiError ? e.message : undefined),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open={open} onClose={onClose} title="Registrar ocorrência" busy={m.isPending}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={m.isPending} disabled={!f.employeeId || !f.startDate || f.description.trim().length < 5} onClick={() => m.mutate()}>Registrar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <EmployeeSelect label="Colaborador" required allLabel="Selecione" value={f.employeeId} onChange={set('employeeId')} wrapperClassName="sm:col-span-2" />
        <Select label="Tipo" value={f.type} onChange={set('type')} wrapperClassName="sm:col-span-2">{Object.entries(OCCURRENCE_TYPES).filter(([k]) => k !== 'ABSENCE').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Input type="date" label="Início" required value={f.startDate} onChange={set('startDate')} />
        <Input type="date" label="Fim" value={f.endDate} min={f.startDate} onChange={set('endDate')} hint="Vazio = mesmo dia." />
        <Input type="number" label="Minutos (ausência parcial)" min={1} max={1440} value={f.minutes} onChange={set('minutes')} />
        <div />
        <Textarea label="Descrição" required rows={3} value={f.description} onChange={set('description')} wrapperClassName="sm:col-span-2" />
      </div>
    </Modal>
  );
}
