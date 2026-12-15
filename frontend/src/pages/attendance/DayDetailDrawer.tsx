import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CirclePlus, Clock4, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { AttendanceBadge, Drawer, Minutes } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert, ErrorState, Spinner } from '@/components/ui/Feedback';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatDateTime } from '@/lib/format';
import { ORIGIN_LABELS } from '@/lib/labels';
import { fmtDate, hm, weekdayOf } from '@/lib/time';
import { ApiError } from '@/services/api';
import { attendanceService } from '@/services/modules.service';

const ADJ: Record<string, string> = { ADD_PUNCH: 'Inclusão de marcação', DISREGARD_PUNCH: 'Marcação desconsiderada', ALLOWANCE: 'Abono' };

export function DayDetailDrawer({ employeeId, date, onClose }: { employeeId: string | null; date: string | null; onClose: () => void }) {
  const open = !!employeeId && !!date;
  const { can, user } = useAuth();
  const tz = user!.company.timezone;
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['day', employeeId, date], queryFn: () => attendanceService.detail(employeeId!, date!), enabled: open });
  const [mode, setMode] = useState<'' | 'ADD_PUNCH' | 'DISREGARD_PUNCH' | 'ALLOWANCE'>('');
  const [time, setTime] = useState('');
  const [nextDay, setNextDay] = useState(false);
  const [recordId, setRecordId] = useState('');
  const [minutes, setMinutes] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['day', employeeId, date] }); qc.invalidateQueries({ queryKey: ['attendance'] }); qc.invalidateQueries({ queryKey: ['month'] }); };
  const save = useMutation({
    mutationFn: () => attendanceService.adjust({ employeeId, date, type: mode, reason, ...(mode === 'ADD_PUNCH' ? { time, nextDay } : {}), ...(mode === 'DISREGARD_PUNCH' ? { timeRecordId: recordId } : {}), ...(mode === 'ALLOWANCE' ? { minutes: Number(minutes) } : {}) }),
    onSuccess: () => { toast.success('Correção registrada.', 'A marcação original foi preservada; a apuração foi recalculada.'); setMode(''); setReason(''); setTime(''); setMinutes(''); setErr(null); refresh(); },
    onError: (e) => setErr(e instanceof ApiError ? e.message : 'Não foi possível registrar.'),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => attendanceService.revoke(id, 'Revogado pelo RH na tela de detalhes do dia'),
    onSuccess: () => { toast.success('Correção revogada.'); refresh(); },
    onError: (e) => toast.error('Não foi possível revogar.', e instanceof ApiError ? e.message : undefined),
  });
  const d = q.data;
  const r = d?.result;
  const p = d?.planned;

  return (
    <Drawer open={open} onClose={onClose} title={d ? d.employee.fullName : 'Detalhes do dia'} subtitle={date ? `${weekdayOf(date)}, ${fmtDate(date)}` : undefined}>
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> : d && (
        <div className="space-y-6">
          <section className="grid gap-3 sm:grid-cols-4">
            {[['Previsto', r?.expectedMinutes], ['Trabalhado', r?.workedMinutes], ['Intervalo', r?.breakMinutes]].map(([l, v]) => (
              <div key={l as string} className="rounded-xl border border-line p-3"><p className="text-xs text-muted">{l}</p><p className="mt-1 font-semibold"><Minutes value={v as number} /></p></div>
            ))}
            <div className="rounded-xl border border-line p-3"><p className="text-xs text-muted">Saldo</p><p className="mt-1 font-semibold"><Minutes value={r?.balanceMinutes} signed /></p></div>
          </section>
          <div className="flex flex-wrap items-center gap-2">
            {r && <AttendanceBadge status={r.status} inProgress={r.columns.inProgress} />}
            {r?.flags.map((f) => <AttendanceBadge key={f} status={f} />)}
            {!!r?.lateMinutes && <Badge tone="warning">Atraso {hm(r.lateMinutes)}</Badge>}
            {!!r?.earlyLeaveMinutes && <Badge tone="warning">Saída antecipada {hm(r.earlyLeaveMinutes)}</Badge>}
            {!!r?.nightMinutes && <Badge>Noturno {hm(r.nightMinutes)}</Badge>}
            {!!r?.allowanceMinutes && <Badge tone="success">Abono {hm(r.allowanceMinutes)}</Badge>}
          </div>
          <p className="text-sm text-muted">
            Jornada prevista: {p ? (p.isWorkday ? `${hm(p.startMinute)}–${hm(p.endMinute)}${p.breakStartMinute !== null ? ` (intervalo ${hm(p.breakStartMinute)}–${hm(p.breakEndMinute)})` : ''} · ${hm(p.expectedMinutes)}` : 'folga') : 'sem jornada vinculada'}
          </p>
          {r?.notes?.length ? <Alert tone="info">{r.notes.join(' ')}</Alert> : null}

          <section>
            <h3 className="mb-2 text-sm font-semibold">Marcações registradas</h3>
            {!d.records.length ? <p className="text-sm text-muted">Nenhuma marcação neste dia.</p> : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {d.records.map((rec) => (
                  <li key={rec.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                    <Clock4 className="size-4 text-subtle" />
                    <span className={`tabular font-medium ${rec.disregarded ? 'text-subtle line-through' : ''}`}>{formatDateTime(rec.recordedAt, tz)}</span>
                    <Badge>{ORIGIN_LABELS[rec.origin]}</Badge>
                    {rec.device && <span className="text-xs text-muted">{rec.device}</span>}
                    {rec.disregarded && <Badge tone="warning">Desconsiderada</Badge>}
                    {rec.rawPayload != null && (
                      <details className="w-full text-xs text-muted"><summary className="cursor-pointer">Evento original</summary><pre className="mt-1 overflow-x-auto rounded-lg bg-elevated p-2">{JSON.stringify(rec.rawPayload, null, 2)}</pre></details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Correções administrativas</h3>
            {!d.adjustments.length ? <p className="text-sm text-muted">Nenhuma correção neste dia.</p> : (
              <ul className="space-y-2">
                {d.adjustments.map((a) => (
                  <li key={a.id} className="rounded-xl border border-line px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{ADJ[a.type]}{a.punchTime ? ` · ${formatDateTime(a.punchTime, tz)}` : ''}{a.minutes ? ` · ${hm(a.minutes)}` : ''}</span>
                      {a.revokedAt ? <Badge>Revogada</Badge> : can('attendance.adjust') && <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} loading={revoke.isPending} onClick={() => revoke.mutate(a.id)}>Revogar</Button>}
                    </div>
                    <p className="mt-1 text-muted">{a.reason}</p>
                    <p className="mt-1 text-xs text-subtle">{a.createdBy} · {formatDateTime(a.createdAt, tz)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {can('attendance.adjust') && (
            <section className="rounded-xl border border-line p-4">
              <h3 className="text-sm font-semibold">Nova correção</h3>
              <p className="mt-0.5 text-xs text-muted">As marcações recebidas nunca são alteradas: a correção é registrada separadamente, com justificativa e responsável.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant={mode === 'ADD_PUNCH' ? 'primary' : 'secondary'} icon={<CirclePlus className="size-3.5" />} onClick={() => setMode('ADD_PUNCH')}>Incluir marcação</Button>
                <Button size="sm" variant={mode === 'DISREGARD_PUNCH' ? 'primary' : 'secondary'} icon={<Ban className="size-3.5" />} onClick={() => setMode('DISREGARD_PUNCH')} disabled={!d.records.length}>Desconsiderar marcação</Button>
                <Button size="sm" variant={mode === 'ALLOWANCE' ? 'primary' : 'secondary'} onClick={() => setMode('ALLOWANCE')}>Abonar minutos</Button>
              </div>
              {mode && (
                <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
                  {err && <Alert tone="error" className="sm:col-span-2">{err}</Alert>}
                  {mode === 'ADD_PUNCH' && (<><Input label="Horário" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
                    <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={nextDay} onChange={(e) => setNextDay(e.target.checked)} className="size-4 accent-[var(--wtp-primary)]" />No dia seguinte (virada de dia)</label></>)}
                  {mode === 'DISREGARD_PUNCH' && (
                    <Select label="Marcação" required value={recordId} onChange={(e) => setRecordId(e.target.value)} wrapperClassName="sm:col-span-2">
                      <option value="">Selecione</option>
                      {d.records.filter((x) => !x.disregarded).map((x) => <option key={x.id} value={x.id}>{formatDateTime(x.recordedAt, tz)} · {ORIGIN_LABELS[x.origin]}</option>)}
                    </Select>
                  )}
                  {mode === 'ALLOWANCE' && <Input label="Minutos abonados" type="number" min={1} max={1440} required value={minutes} onChange={(e) => setMinutes(e.target.value)} />}
                  <Textarea label="Justificativa" required rows={2} value={reason} onChange={(e) => setReason(e.target.value)} hint="Obrigatória (mín. 5 caracteres). Fica registrada na auditoria." wrapperClassName="sm:col-span-2" />
                  <div className="flex gap-2 sm:col-span-2"><Button type="submit" loading={save.isPending} disabled={reason.trim().length < 5}>Registrar correção</Button><Button variant="ghost" onClick={() => setMode('')}>Cancelar</Button></div>
                </form>
              )}
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
}
