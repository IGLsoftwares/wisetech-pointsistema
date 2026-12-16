import { useQuery } from '@tanstack/react-query';
import {
  AlarmClock,
  ArrowUpRight,
  Building2,
  CalendarX2,
  Clock3,
  Coffee,
  Fingerprint,
  Hourglass,
  LogIn,
  RefreshCw,
  TimerReset,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DepartmentSelect, StatCard, Tabs } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative } from '@/lib/format';
import { AUDIT_ACTION_LABELS, DEVICE_STATUS, ENTITY_LABELS, OCCURRENCE_TYPES, ORIGIN_LABELS, REVIEW_STATUS } from '@/lib/labels';
import { addDaysISO, fmtDate, hoursLabel, todayISO } from '@/lib/time';
import { dashboardService, type Dashboard as DashboardData } from '@/services/modules.service';

const C = { blue: 'var(--wtp-primary)', green: 'var(--wtp-success)', amber: 'var(--wtp-warning)', red: 'var(--wtp-danger)', grid: 'var(--wtp-line)', muted: 'var(--wtp-muted)' };
const axis = { stroke: C.muted, fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltip = {
  contentStyle: { background: 'var(--wtp-card)', border: '1px solid var(--wtp-line-strong)', borderRadius: 12, fontSize: 12, color: 'var(--wtp-fg)', boxShadow: 'var(--wtp-shadow)' },
  labelStyle: { color: 'var(--wtp-muted)', marginBottom: 4 },
  itemStyle: { color: 'var(--wtp-fg)', padding: 0 },
  cursor: { fill: 'var(--wtp-elevated)' },
};
const short = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const TONE_CHIP = { primary: 'bg-primary-soft text-primary', success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning', danger: 'bg-danger-soft text-danger', neutral: 'bg-elevated text-muted' };

function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date()));
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

function Legend({ items }: { items: { label: string; color: string; line?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className={i.line ? 'h-0.5 w-3 rounded-full' : 'size-2.5 rounded-[3px]'} style={{ background: i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function TodayItem({ icon: Icon, label, value, tone }: { icon: LucideIcon; label: string; value: number; tone: keyof typeof TONE_CHIP }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-bg/40 px-3 py-2.5">
      <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', TONE_CHIP[tone])}><Icon className="size-4" /></span>
      <span className="min-w-0 flex-1 truncate text-sm text-muted">{label}</span>
      <span className="metric text-lg">{value}</span>
    </li>
  );
}

function TodayCard({ d, today, updatedAt, tz }: { d: DashboardData; today: string; updatedAt: number; tz: string }) {
  const i = d.indicators;
  const rate = i.expectedToday ? Math.round((i.presentToday / i.expectedToday) * 100) : null;
  return (
    <Card className="flex flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">Presença hoje</h2>
          <p className="mt-0.5 text-xs text-muted">{fmtDate(today)} · {i.expectedToday} com jornada prevista</p>
        </div>
        <span className="flex items-center gap-1.5 text-xs text-muted" title="Atualiza automaticamente a cada minuto">
          <RefreshCw className="size-3.5" aria-hidden />
          {new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(updatedAt)}
        </span>
      </div>
      <div className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-1">
        <p className="metric text-5xl">
          {i.presentToday}
          <span className="text-2xl text-muted">/{i.expectedToday}</span>
        </p>
        <p className="pb-1.5 text-sm text-muted">{rate === null ? 'sem jornada hoje' : `${rate}% presentes`}</p>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-label="Taxa de presença hoje" aria-valuenow={rate ?? 0} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${rate ?? 0}%` }} />
      </div>
      <ul className="mt-5 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        <TodayItem icon={AlarmClock} label="Atrasados" value={i.lateToday} tone="warning" />
        <TodayItem icon={CalendarX2} label="Ausentes" value={i.absentToday} tone="danger" />
        <TodayItem icon={Coffee} label="Em intervalo" value={i.onBreak} tone="primary" />
        <TodayItem icon={LogIn} label="Sem entrada" value={i.noEntry} tone="neutral" />
      </ul>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4 text-sm max-lg:mt-5">
        <span className="flex items-center gap-2 text-muted"><Clock3 className="size-4 text-primary" aria-hidden />Horas trabalhadas hoje</span>
        <span className="metric text-base">{hoursLabel(i.workedTodayMinutes)}</span>
      </div>
    </Card>
  );
}

type ActivityTab = 'records' | 'changes' | 'justifications';

function ActivityCard({ d, tz }: { d: DashboardData; tz: string }) {
  const [tab, setTab] = useState<ActivityTab>('records');
  const row = 'flex items-center justify-between gap-3 px-5 py-3 text-sm';
  return (
    <Card className="flex flex-col">
      <CardHeader title="Atividade recente" />
      <div className="px-5 pt-4">
        <Tabs value={tab} onChange={setTab} items={[{ value: 'records', label: 'Marcações' }, { value: 'changes', label: 'Alterações' }, { value: 'justifications', label: 'Justificativas' }]} />
      </div>
      <ul className="mt-2 max-h-80 flex-1 divide-y divide-line overflow-y-auto">
        {tab === 'records' &&
          (d.recent.records.length ? d.recent.records.map((r) => (
            <li key={r.id} className={row}>
              <span className="min-w-0 truncate font-medium">{r.employee}</span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-muted"><Badge>{ORIGIN_LABELS[r.origin]}</Badge><span className="tabular">{formatDateTime(r.at, tz).slice(-5)}</span></span>
            </li>
          )) : <li className="px-5 py-8 text-sm text-muted">Nenhuma marcação recebida.</li>)}
        {tab === 'changes' &&
          (d.recent.adminChanges.length ? d.recent.adminChanges.map((a) => (
            <li key={a.id} className={row}>
              <span className="min-w-0 truncate">{AUDIT_ACTION_LABELS[a.action] ?? a.action} <span className="text-muted">· {ENTITY_LABELS[a.entity] ?? a.entity}</span></span>
              <span className="shrink-0 text-xs text-muted">{formatRelative(a.at)}</span>
            </li>
          )) : <li className="px-5 py-8 text-sm text-muted">Nenhuma alteração registrada.</li>)}
        {tab === 'justifications' && (
          <>
            {d.recent.justifications.map((j) => (
              <li key={j.id} className={row}>
                <span className="min-w-0 truncate">{j.employee} <span className="text-muted">· {OCCURRENCE_TYPES[j.type]}</span></span>
                <Badge tone={REVIEW_STATUS[j.status]?.tone}>{REVIEW_STATUS[j.status]?.label}</Badge>
              </li>
            ))}
            {d.recent.imports.map((i) => (
              <li key={i.id} className={row}>
                <span className="min-w-0 truncate">{i.fileName}</span>
                <span className="shrink-0 text-xs text-muted">{i.imported}/{i.total} importadas</span>
              </li>
            ))}
            {!d.recent.justifications.length && !d.recent.imports.length && <li className="px-5 py-8 text-sm text-muted">Nenhuma justificativa ou importação recente.</li>}
          </>
        )}
      </ul>
    </Card>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const tz = user!.company.timezone;
  const today = todayISO(tz);
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [departmentId, setDepartmentId] = useState('');
  const [freq, setFreq] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const q = useQuery({ queryKey: ['dashboard', from, to, departmentId], queryFn: () => dashboardService.get({ from, to, departmentId }), refetchInterval: 60_000 });
  const d = q.data;
  const presets = [
    { label: 'Este mês', from: `${today.slice(0, 7)}-01`, to: today },
    { label: '7 dias', from: addDaysISO(today, -6), to: today },
    { label: '30 dias', from: addDaysISO(today, -29), to: today },
    { label: '90 dias', from: addDaysISO(today, -89), to: today },
  ];

  const freqData =
    freq === 'daily'
      ? d?.charts.daily.filter((x) => x.expected > 0).map((x) => ({ label: short(x.date), Presentes: x.present, Faltas: x.absent, Atrasos: x.late }))
      : (freq === 'weekly' ? d?.charts.weekly : d?.charts.monthly)?.map((x) => ({ label: freq === 'weekly' ? `Sem. ${short(x.period)}` : `${MONTHS[Number(x.period.slice(5, 7)) - 1]}/${x.period.slice(2, 4)}`, Presentes: x.present, Faltas: x.absent, Atrasos: x.late }));
  const workDays = d?.charts.daily.filter((x) => x.expected > 0) ?? [];
  const sum = (k: 'expected' | 'present' | 'absent' | 'late') => workDays.reduce((a, x) => a + x[k], 0);
  const periodRate = sum('expected') ? Math.round((sum('present') / sum('expected')) * 1000) / 10 : null;
  const maxOvertime = Math.max(1, ...(d?.charts.overtimeByEmployee.map((x) => x.minutes) ?? [1]));

  return (
    <>
      <div className="mb-6 flex flex-col gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold sm:text-2xl">{greeting(tz)}, {user!.name.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-muted">Visão geral do ponto: hoje em tempo real e indicadores do período.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div role="group" aria-label="Período rápido" className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-card p-1 sm:inline-flex">
            {presets.map((p) => {
              const active = from === p.from && to === p.to;
              return (
                <button key={p.label} onClick={() => (setFrom(p.from), setTo(p.to))} aria-pressed={active} className={cn('rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors', active ? 'bg-primary-soft text-fg' : 'text-muted hover:text-fg')}>{p.label}</button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Input type="date" aria-label="Data inicial" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} wrapperClassName="sm:w-40" />
            <Input type="date" aria-label="Data final" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} wrapperClassName="sm:w-40" />
          </div>
          <DepartmentSelect aria-label="Departamento" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} wrapperClassName="sm:w-60" />
        </div>
      </div>

      {q.isError ? (
        <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
      ) : !d ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
          <div className="grid grid-cols-2 gap-4 lg:col-span-7">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}</div>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-6">
          <section aria-label="Indicadores" className="grid gap-4 sm:gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5"><TodayCard d={d} today={today} updatedAt={q.dataUpdatedAt} tz={tz} /></div>
            <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:col-span-7">
              <StatCard label="Ocorrências pendentes" value={d.indicators.pendingOccurrences} hint="Aguardando análise do RH" icon={TriangleAlert} tone="warning" to="/ocorrencias" />
              <StatCard label="Horas extras" value={hoursLabel(d.indicators.overtimePeriodMinutes)} hint={`${fmtDate(d.period.from)} a ${fmtDate(d.period.to)}`} icon={TimerReset} tone="primary" to="/banco-de-horas" />
              <StatCard label="Banco de horas" value={hoursLabel(d.indicators.timeBankTotalMinutes)} hint="Saldo somado da equipe" icon={Hourglass} tone={d.indicators.timeBankTotalMinutes < 0 ? 'danger' : 'success'} to="/banco-de-horas" />
              <StatCard label="Colaboradores ativos" value={d.indicators.totalEmployees} hint={periodRate === null ? 'Sem jornada no período' : `${periodRate.toLocaleString('pt-BR')}% de presença no período`} icon={Users} tone="neutral" to="/colaboradores" />
            </div>
          </section>

          <section aria-label="Gráficos" className="grid gap-4 sm:gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Frequência"
                description="Presenças e faltas por dia de jornada prevista; atrasos em linha"
                actions={<Tabs value={freq} onChange={setFreq} items={[{ value: 'daily', label: 'Diária' }, { value: 'weekly', label: 'Semanal' }, { value: 'monthly', label: 'Mensal' }]} />}
              />
              <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                {[
                  { label: 'Presença média', value: periodRate === null ? '—' : `${periodRate.toLocaleString('pt-BR')}%` },
                  { label: 'Faltas', value: sum('absent') },
                  { label: 'Atrasos', value: sum('late') },
                ].map((k) => (
                  <div key={k.label} className="px-4 py-3 sm:px-5">
                    <p className="text-xs text-muted">{k.label}</p>
                    <p className="metric mt-0.5 text-lg sm:text-xl">{k.value}</p>
                  </div>
                ))}
              </div>
              <div className="px-2 pt-4 pb-2 sm:px-4">
                <div className="h-60 sm:h-72">
                  {freqData?.length ? (
                    <ResponsiveContainer>
                      <ComposedChart data={freqData} barCategoryGap="22%">
                        <CartesianGrid stroke={C.grid} vertical={false} />
                        <XAxis dataKey="label" {...axis} minTickGap={8} />
                        <YAxis {...axis} allowDecimals={false} width={30} />
                        <Tooltip {...tooltip} />
                        <Bar dataKey="Presentes" stackId="a" fill={C.blue} />
                        <Bar dataKey="Faltas" stackId="a" fill={C.red} radius={[4, 4, 0, 0]} />
                        <Line type="monotone" dataKey="Atrasos" stroke={C.amber} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  ) : <EmptyState icon={Clock3} title="Sem dias de jornada no período" />}
                </div>
                <div className="px-2 pt-2 pb-2"><Legend items={[{ label: 'Presentes', color: C.blue }, { label: 'Faltas', color: C.red }, { label: 'Atrasos', color: C.amber, line: true }]} /></div>
              </div>
            </Card>

            <Card>
              <CardHeader title="Presença por departamento" description="Taxa no período selecionado" />
              <ul className="space-y-4 p-5">
                {d.charts.byDepartment.length ? d.charts.byDepartment.map((x) => (
                  <li key={x.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2 font-medium"><Building2 className="size-4 shrink-0 text-muted" aria-hidden /><span className="truncate">{x.name}</span></span>
                      <span className="metric text-sm">{x.rate === null ? '—' : `${x.rate.toLocaleString('pt-BR')}%`}</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                      <div className={cn('h-full rounded-full', (x.rate ?? 0) >= 95 ? 'bg-success' : (x.rate ?? 0) >= 85 ? 'bg-warning' : 'bg-danger')} style={{ width: `${x.rate ?? 0}%` }} />
                    </div>
                    <p className="mt-1.5 text-xs text-muted">{x.employees} colaboradores · {x.lateDays} atrasos · {x.absentDays} faltas</p>
                  </li>
                )) : <li className="py-6 text-sm text-muted">Nenhum departamento com jornada no período.</li>}
              </ul>
            </Card>
          </section>

          <section aria-label="Detalhes" className="grid gap-4 sm:gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader title="Horas extras por colaborador" description="Maiores totais no período" />
              <ul className="space-y-3.5 p-5">
                {d.charts.overtimeByEmployee.length ? d.charts.overtimeByEmployee.slice(0, 6).map((x, idx) => (
                  <li key={x.id} className="flex items-center gap-3">
                    <span className="tabular w-4 shrink-0 text-xs text-muted">{idx + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="truncate">{x.name.replace(' (DEMO)', '')}</span>
                        <span className="metric shrink-0 text-sm">{hoursLabel(x.minutes)}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-elevated"><div className="h-full rounded-full bg-primary" style={{ width: `${(x.minutes / maxOvertime) * 100}%` }} /></div>
                    </div>
                  </li>
                )) : <li><EmptyState icon={TimerReset} title="Nenhuma hora extra no período" /></li>}
              </ul>
            </Card>

            <ActivityCard d={d} tz={tz} />

            <Card className="flex flex-col">
              <CardHeader
                title="Equipamentos"
                description="Status só com comunicação real recebida"
                actions={<Link to="/equipamentos" className="flex items-center gap-1 text-sm text-muted hover:text-fg">Gerenciar<ArrowUpRight className="size-4" aria-hidden /></Link>}
              />
              <ul className="divide-y divide-line">
                {d.devices.map((dev) => (
                  <li key={dev.id} className="p-5">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-elevated text-primary"><Fingerprint className="size-5" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="truncate font-medium">{dev.name}</p>
                          <Badge tone={DEVICE_STATUS[dev.status]?.tone}>{DEVICE_STATUS[dev.status]?.label}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">{dev.manufacturer} · {dev.model ?? 'modelo não identificado'}{dev.isDemo ? ' · demonstração' : ''}</p>
                      </div>
                    </div>
                    <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                      <div><dt className="text-xs text-muted">Comunicação</dt><dd className="mt-0.5">{dev.lastCommunicationAt ? formatRelative(dev.lastCommunicationAt) : '—'}</dd></div>
                      <div><dt className="text-xs text-muted">Sincronização</dt><dd className="mt-0.5">{dev.lastSyncAt ? formatRelative(dev.lastSyncAt) : '—'}</dd></div>
                      <div><dt className="text-xs text-muted">Registros</dt><dd className="metric mt-0.5 text-sm">{dev.events}</dd></div>
                    </dl>
                    {dev.lastError && <p className="mt-3 rounded-lg bg-elevated px-3 py-2 text-xs text-muted">{dev.lastError}</p>}
                  </li>
                ))}
                {!d.devices.length && <li className="p-5 text-sm text-muted">Nenhum equipamento cadastrado.</li>}
              </ul>
              {(user!.company.isDemo || d.recent.syncProblems.length > 0) && (
                <div className="mt-auto space-y-1.5 border-t border-line p-5 text-xs text-muted">
                  {user!.company.isDemo && <p className="flex gap-2"><TriangleAlert className="size-3.5 shrink-0 text-warning" aria-hidden />O terminal Hikvision real ainda não foi identificado; os registros vêm do equipamento de demonstração.</p>}
                  {d.recent.syncProblems.map((p, i) => <p key={i} className="flex gap-2"><TriangleAlert className="size-3.5 shrink-0 text-danger" aria-hidden />{p.device}: {p.message}</p>)}
                </div>
              )}
            </Card>
          </section>
        </div>
      )}
    </>
  );
}
