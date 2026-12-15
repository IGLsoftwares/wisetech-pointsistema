import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, History, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Drawer } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert, EmptyState, ErrorState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { OVERTIME_POLICY, SCHEDULE_TYPES } from '@/lib/labels';
import { fmtDate, hm, hoursLabel, todayISO, WEEKDAYS_LONG } from '@/lib/time';
import { ApiError } from '@/services/api';
import { schedulesService, type Schedule, type ScheduleVersion } from '@/services/modules.service';

interface DayRow { dayIndex: number; isWorkday: boolean; start: string; end: string; breakStart: string; breakEnd: string; expectedMinutes: string }
const toMin = (v: string) => (v ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) : 0);
function preview(d: DayRow, type: string) {
  if (!d.isWorkday) return 0;
  if (type === 'FLEXIBLE') return Number(d.expectedMinutes) || 0;
  if (!d.start || !d.end) return 0;
  const s = toMin(d.start), e = toMin(d.end);
  const span = e > s ? e - s : 1440 - s + e;
  const br = d.breakStart && d.breakEnd ? (toMin(d.breakEnd) - toMin(d.breakStart) + 1440) % 1440 : 0;
  return span - br;
}
const week = (work: (i: number) => boolean, start: string, end: string, bs = '', be = ''): DayRow[] =>
  Array.from({ length: 7 }, (_, i) => ({ dayIndex: i, isWorkday: work(i), start: work(i) ? start : '', end: work(i) ? end : '', breakStart: work(i) ? bs : '', breakEnd: work(i) ? be : '', expectedMinutes: '' }));
const weekdays = (i: number) => i >= 1 && i <= 5;
const TEMPLATES = [
  { label: '5x2 · 8h/dia (40h)', days: () => week(weekdays, '08:00', '17:00', '12:00', '13:00') },
  { label: '5x2 · 8h24/dia (42h, transição)', days: () => week(weekdays, '08:00', '17:24', '12:00', '13:00') },
  { label: 'Estágio 5x2 · 6h/dia (30h)', days: () => week(weekdays, '13:00', '19:00') },
];
const defaultRules = { toleranceEntryMinutes: 5, toleranceExitMinutes: 5, dailyToleranceMinutes: 10, minBreakMinutes: 60, nightStart: '22:00', nightEnd: '05:00', reducedNightHour: false, overtimePolicy: 'MANUAL', timeBankEnabled: false, timeBankExpirationDays: '', legalInstrument: '', cycleLengthDays: '', cycleAnchorDate: '' };

export function SchedulesPage() {
  const { can } = useAuth();
  const [editor, setEditor] = useState<{ schedule?: Schedule } | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['schedules'], queryFn: schedulesService.list });
  return (
    <>
      <PageHeader title="Jornadas de trabalho" description="Jornadas fixas, escalas e flexíveis. Toda alteração gera uma nova versão com data de vigência e respeita os parâmetros legais configurados (escala 5x2)."
        actions={can('schedules.write') && <Button icon={<Plus className="size-4" />} onClick={() => setEditor({})}>Nova jornada</Button>} />
      {q.isLoading ? <Skeleton className="h-64" /> : q.isError ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> : !q.data!.length ? <Card><EmptyState icon={CalendarClock} title="Nenhuma jornada" /></Card> : (
        <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
          {q.data!.map((s) => {
            const v = s.current;
            const ok = s.labor && !s.labor.violations.length;
            return (
              <Card key={s.id} className={s.active ? 'p-5' : 'p-5 opacity-60'}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><h2 className="font-semibold">{s.name}</h2><p className="text-sm text-muted">{SCHEDULE_TYPES[s.type]} · {s.employees} colaborador(es)</p></div>
                  {!s.active ? <Badge>Inativa</Badge> : ok ? <Badge tone="success"><CheckCircle2 className="size-3" />Regra 5x2</Badge> : <Badge tone="danger"><TriangleAlert className="size-3" />Fora da regra</Badge>}
                </div>
                {v && (
                  <>
                    <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs">
                      {Array.from({ length: s.type === 'ROTATION' ? Math.min(v.cycleLengthDays ?? 7, 14) : 7 }, (_, i) => {
                        const d = v.days.find((x) => x.dayIndex === i);
                        return (
                          <div key={i} className={`rounded-lg px-1 py-2 ${d?.isWorkday ? 'bg-primary-soft text-fg' : 'bg-elevated text-subtle'}`}>
                            <p className="font-medium">{s.type === 'ROTATION' ? `D${i + 1}` : WEEKDAYS_LONG[i].slice(0, 3)}</p>
                            <p className="tabular mt-0.5">{d?.isWorkday ? hm(d.expectedMinutes) : 'folga'}</p>
                          </div>
                        );
                      })}
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                      <div><dt className="text-xs text-subtle">Carga semanal</dt><dd className="font-medium">{hoursLabel(s.labor?.weeklyMinutes ?? v.weeklyMinutes)}</dd></div>
                      <div><dt className="text-xs text-subtle">Descansos (mín. em 7 dias)</dt><dd className="font-medium">{s.labor?.minRestDaysIn7 ?? '—'}</dd></div>
                      <div><dt className="text-xs text-subtle">Tolerâncias</dt><dd>{v.toleranceEntryMinutes}/{v.toleranceExitMinutes} min · diária {v.dailyToleranceMinutes} min</dd></div>
                      <div><dt className="text-xs text-subtle">Horas extras</dt><dd>{OVERTIME_POLICY[v.overtimePolicy]}{v.timeBankEnabled ? ' · banco habilitado' : ''}</dd></div>
                    </dl>
                    {s.labor?.violations.map((x) => <Alert key={x} tone="error" className="mt-3">{x}</Alert>)}
                    <p className="mt-3 text-xs text-subtle">Versão {v.version} vigente desde {fmtDate(v.effectiveFrom)}{v.legalInstrument ? ` · ${v.legalInstrument}` : ''}</p>
                  </>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" icon={<History className="size-3.5" />} onClick={() => setHistory(s.id)}>Histórico ({s.versionsCount})</Button>
                  {can('schedules.write') && s.active && <Button size="sm" variant="secondary" onClick={() => setEditor({ schedule: s })}>Alterar (nova vigência)</Button>}
                  {can('schedules.write') && <ToggleSchedule s={s} />}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <ScheduleEditor state={editor} onClose={() => setEditor(null)} />
      <HistoryDrawer id={history} onClose={() => setHistory(null)} />
    </>
  );
}

function ToggleSchedule({ s }: { s: Schedule }) {
  const qc = useQueryClient();
  const toast = useToast();
  const m = useMutation({ mutationFn: () => schedulesService.update(s.id, { active: !s.active }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['schedules'] }); toast.success(s.active ? 'Jornada desativada.' : 'Jornada reativada.'); }, onError: (e) => toast.error('Não foi possível alterar.', e instanceof ApiError ? e.message : undefined) });
  return <Button size="sm" variant="ghost" loading={m.isPending} onClick={() => m.mutate()}>{s.active ? 'Desativar' : 'Reativar'}</Button>;
}

function ScheduleEditor({ state, onClose }: { state: { schedule?: Schedule } | null; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const editing = state?.schedule;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'FIXED' | 'ROTATION' | 'FLEXIBLE'>('FIXED');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [days, setDays] = useState<DayRow[]>(TEMPLATES[0].days());
  const [rules, setRules] = useState({ ...defaultRules });
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    setErr(null);
    const v = editing?.current as ScheduleVersion | undefined;
    setName(editing?.name ?? ''); setDescription(editing?.description ?? ''); setType(editing?.type ?? 'FIXED');
    setEffectiveFrom(todayISO(user!.company.timezone)); setChangeReason('');
    if (v) {
      setDays(v.days.map((d) => ({ dayIndex: d.dayIndex, isWorkday: d.isWorkday, start: d.start ?? '', end: d.end ?? '', breakStart: d.breakStart ?? '', breakEnd: d.breakEnd ?? '', expectedMinutes: String(d.expectedMinutes) })));
      setRules({ toleranceEntryMinutes: v.toleranceEntryMinutes, toleranceExitMinutes: v.toleranceExitMinutes, dailyToleranceMinutes: v.dailyToleranceMinutes, minBreakMinutes: v.minBreakMinutes, nightStart: v.nightStart, nightEnd: v.nightEnd, reducedNightHour: v.reducedNightHour, overtimePolicy: v.overtimePolicy, timeBankEnabled: v.timeBankEnabled, timeBankExpirationDays: v.timeBankExpirationDays ? String(v.timeBankExpirationDays) : '', legalInstrument: v.legalInstrument ?? '', cycleLengthDays: v.cycleLengthDays ? String(v.cycleLengthDays) : '', cycleAnchorDate: v.cycleAnchorDate ?? '' });
    } else { setDays(TEMPLATES[0].days()); setRules({ ...defaultRules }); }
  }, [state, editing, user]);

  useEffect(() => {
    if (type !== 'ROTATION') return;
    const n = Number(rules.cycleLengthDays) || 0;
    if (n > 0 && n !== days.length) setDays(Array.from({ length: n }, (_, i) => days[i] ?? { dayIndex: i, isWorkday: false, start: '', end: '', breakStart: '', breakEnd: '', expectedMinutes: '' }));
  }, [type, rules.cycleLengthDays, days]);

  const weekly = (() => {
    const len = days.length || 7;
    let max = 0;
    for (let s = 0; s < len; s++) { let t = 0; for (let k = 0; k < 7; k++) t += preview(days[(s + k) % len], type); max = Math.max(max, t); }
    return max;
  })();

  const m = useMutation({
    mutationFn: () => {
      const body = {
        ...rules,
        toleranceEntryMinutes: Number(rules.toleranceEntryMinutes), toleranceExitMinutes: Number(rules.toleranceExitMinutes), dailyToleranceMinutes: Number(rules.dailyToleranceMinutes), minBreakMinutes: Number(rules.minBreakMinutes),
        timeBankExpirationDays: rules.timeBankExpirationDays ? Number(rules.timeBankExpirationDays) : undefined, legalInstrument: rules.legalInstrument || undefined,
        cycleLengthDays: type === 'ROTATION' ? Number(rules.cycleLengthDays) : undefined, cycleAnchorDate: type === 'ROTATION' ? rules.cycleAnchorDate : undefined,
        effectiveFrom,
        days: days.map((d) => ({ dayIndex: d.dayIndex, isWorkday: d.isWorkday, ...(d.isWorkday ? { start: d.start || undefined, end: d.end || undefined, breakStart: d.breakStart || undefined, breakEnd: d.breakEnd || undefined, expectedMinutes: type === 'FLEXIBLE' ? Number(d.expectedMinutes) : undefined } : {}) })),
      };
      return editing ? schedulesService.newVersion(editing.id, { ...body, changeReason }) : schedulesService.create({ ...body, name, description: description || undefined, type });
    },
    onSuccess: () => { toast.success(editing ? 'Nova versão criada.' : 'Jornada criada.', editing ? 'A apuração a partir da vigência foi recalculada.' : undefined); qc.invalidateQueries({ queryKey: ['schedules'] }); onClose(); },
    onError: (e) => setErr(e instanceof ApiError ? e.message : 'Não foi possível salvar.'),
  });
  const setDay = (i: number, patch: Partial<DayRow>) => setDays(days.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const setRule = (k: keyof typeof rules) => (e: { target: { value: string; checked?: boolean; type?: string } }) => setRules({ ...rules, [k]: e.target.type === 'checkbox' ? !!e.target.checked : e.target.value });

  return (
    <Modal open={!!state} onClose={onClose} busy={m.isPending} size="xl" title={editing ? `Alterar jornada — ${editing.name}` : 'Nova jornada'} description={editing ? 'A alteração cria uma nova versão; a versão atual é encerrada no dia anterior à nova vigência.' : undefined}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={m.isPending} onClick={() => m.mutate()} disabled={editing ? changeReason.trim().length < 5 : name.trim().length < 3}>{editing ? 'Criar nova versão' : 'Criar jornada'}</Button></>}>
      <div className="space-y-5">
        {err && <Alert tone="error">{err}</Alert>}
        <div className="grid gap-4 sm:grid-cols-3">
          {!editing && <Input label="Nome" required value={name} onChange={(e) => setName(e.target.value)} wrapperClassName="sm:col-span-2" />}
          {!editing && <Select label="Tipo" value={type} onChange={(e) => setType(e.target.value as typeof type)}>{Object.entries(SCHEDULE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}
          <Input type="date" label="Vigência a partir de" required value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
          {editing ? <Input label="Motivo da alteração" required value={changeReason} onChange={(e) => setChangeReason(e.target.value)} wrapperClassName="sm:col-span-2" /> : <Input label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} wrapperClassName="sm:col-span-2" />}
        </div>
        {type === 'FIXED' && (
          <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">Modelos:</span>{TEMPLATES.map((t) => <Button key={t.label} size="sm" variant="outline" onClick={() => setDays(t.days())}>{t.label}</Button>)}</div>
        )}
        {type === 'ROTATION' && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Input type="number" label="Dias do ciclo" min={1} max={366} value={rules.cycleLengthDays} onChange={setRule('cycleLengthDays')} />
            <Input type="date" label="Início do ciclo (dia 1)" value={rules.cycleAnchorDate} onChange={setRule('cycleAnchorDate')} />
          </div>
        )}
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-xs text-muted"><tr><th className="px-3 py-2 text-left font-medium">Dia</th><th className="px-3 py-2 text-left font-medium">Trabalha</th>{type === 'FLEXIBLE' ? <th className="px-3 py-2 text-left font-medium">Carga (min)</th> : <><th className="px-3 py-2 text-left font-medium">Entrada</th><th className="px-3 py-2 text-left font-medium">Início intervalo</th><th className="px-3 py-2 text-left font-medium">Fim intervalo</th><th className="px-3 py-2 text-left font-medium">Saída</th></>}<th className="px-3 py-2 text-right font-medium">Previsto</th></tr></thead>
            <tbody className="divide-y divide-line">
              {days.map((d, i) => (
                <tr key={i}>
                  <td className="px-3 py-1.5 font-medium">{type === 'ROTATION' ? `Dia ${i + 1}` : WEEKDAYS_LONG[i]}</td>
                  <td className="px-3 py-1.5"><input type="checkbox" aria-label="Dia de trabalho" checked={d.isWorkday} onChange={(e) => setDay(i, { isWorkday: e.target.checked })} className="size-4 accent-[var(--wtp-primary)]" /></td>
                  {type === 'FLEXIBLE'
                    ? <td className="px-3 py-1.5"><input type="number" aria-label="Carga" disabled={!d.isWorkday} value={d.expectedMinutes} onChange={(e) => setDay(i, { expectedMinutes: e.target.value })} className="h-8 w-24 rounded-md border border-line-strong bg-input px-2" /></td>
                    : (['start', 'breakStart', 'breakEnd', 'end'] as const).map((k) => <td key={k} className="px-3 py-1.5"><input type="time" aria-label={k} disabled={!d.isWorkday} value={d[k]} onChange={(e) => setDay(i, { [k]: e.target.value })} className="h-8 rounded-md border border-line-strong bg-input px-2 disabled:opacity-40" /></td>)}
                  <td className="tabular px-3 py-1.5 text-right">{d.isWorkday ? hm(preview(d, type)) : <span className="text-subtle">folga</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm">Carga semanal (maior janela de 7 dias): <strong className="tabular">{hoursLabel(weekly)}</strong> <span className="text-xs text-muted">— conferida no servidor contra os parâmetros legais configurados (padrão: 40h e 2 descansos).</span></p>
        <fieldset className="grid gap-4 sm:grid-cols-4">
          <legend className="mb-2 text-sm font-semibold">Regras</legend>
          <Input type="number" label="Tolerância entrada (min)" min={0} max={120} value={rules.toleranceEntryMinutes} onChange={setRule('toleranceEntryMinutes')} />
          <Input type="number" label="Tolerância saída (min)" min={0} max={120} value={rules.toleranceExitMinutes} onChange={setRule('toleranceExitMinutes')} />
          <Input type="number" label="Tolerância diária (min)" min={0} max={240} value={rules.dailyToleranceMinutes} onChange={setRule('dailyToleranceMinutes')} />
          <Input type="number" label="Intervalo mínimo (min)" min={0} value={rules.minBreakMinutes} onChange={setRule('minBreakMinutes')} />
          <Input type="time" label="Início período noturno" value={rules.nightStart} onChange={setRule('nightStart')} />
          <Input type="time" label="Fim período noturno" value={rules.nightEnd} onChange={setRule('nightEnd')} />
          <Select label="Horas extras" value={rules.overtimePolicy} onChange={setRule('overtimePolicy')}>{Object.entries(OVERTIME_POLICY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          <Input type="number" label="Validade banco (dias)" min={1} value={rules.timeBankExpirationDays} onChange={setRule('timeBankExpirationDays')} disabled={!rules.timeBankEnabled} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={rules.reducedNightHour} onChange={setRule('reducedNightHour')} className="size-4 accent-[var(--wtp-primary)]" />Hora noturna reduzida (52min30s)</label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={rules.timeBankEnabled} onChange={setRule('timeBankEnabled')} className="size-4 accent-[var(--wtp-primary)]" />Banco de horas habilitado (somente com acordo/instrumento)</label>
          <Textarea label="Instrumento aplicável" rows={2} value={rules.legalInstrument} onChange={setRule('legalInstrument')} wrapperClassName="sm:col-span-4" hint="Ex.: CLT, convenção coletiva, acordo individual de compensação." />
        </fieldset>
      </div>
    </Modal>
  );
}

function HistoryDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const q = useQuery({ queryKey: ['schedule', id], queryFn: () => schedulesService.get(id!), enabled: !!id });
  return (
    <Drawer open={!!id} onClose={onClose} title={q.data ? `Versões — ${q.data.name}` : 'Versões'}>
      {!q.data ? <Spinner /> : (
        <ol className="space-y-3">
          {q.data.versions!.map((v) => (
            <li key={v.id} className="rounded-xl border border-line p-4 text-sm">
              <div className="flex items-center justify-between"><span className="font-semibold">Versão {v.version}</span><Badge tone={v.effectiveTo ? 'neutral' : 'success'}>{fmtDate(v.effectiveFrom)} → {v.effectiveTo ? fmtDate(v.effectiveTo) : 'vigente'}</Badge></div>
              <p className="mt-1 text-muted">{v.changeReason}</p>
              <p className="mt-2 text-xs text-subtle">{hoursLabel(v.weeklyMinutes)} semanais · tolerâncias {v.toleranceEntryMinutes}/{v.toleranceExitMinutes}/{v.dailyToleranceMinutes} min · {v.days.filter((d) => d.isWorkday).map((d) => `${WEEKDAYS_LONG[d.dayIndex]?.slice(0, 3) ?? `D${d.dayIndex + 1}`} ${d.start ?? ''}–${d.end ?? ''}`).join(', ')}</p>
            </li>
          ))}
        </ol>
      )}
    </Drawer>
  );
}
