import { useQuery } from '@tanstack/react-query';
import { AlarmClock, CalendarX2, Clock3, Coffee, Fingerprint, Hourglass, LogIn, TimerReset, TriangleAlert, UserCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DepartmentSelect, StatCard, Tabs } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader } from '@/components/ui/Card';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime, formatRelative } from '@/lib/format';
import { AUDIT_ACTION_LABELS, DEVICE_STATUS, ENTITY_LABELS, OCCURRENCE_TYPES, ORIGIN_LABELS, REVIEW_STATUS } from '@/lib/labels';
import { addDaysISO, fmtDate, hoursLabel, todayISO } from '@/lib/time';
import { dashboardService } from '@/services/modules.service';

const C = { blue: 'var(--wtp-primary)', green: 'var(--wtp-success)', amber: 'var(--wtp-warning)', red: 'var(--wtp-danger)', grid: 'var(--wtp-line)', muted: 'var(--wtp-muted)' };
const axis = { stroke: C.muted, fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltip = { contentStyle: { background: 'var(--wtp-card)', border: '1px solid var(--wtp-line-strong)', borderRadius: 12, fontSize: 12, color: 'var(--wtp-fg)' }, labelStyle: { color: 'var(--wtp-muted)' }, cursor: { fill: 'var(--wtp-elevated)' } };
const short = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date()));
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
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
      ? d?.charts.daily.filter((x) => x.expected > 0).map((x) => ({ label: short(x.date), Presentes: x.present, Faltas: x.absent, Atrasos: x.late, rate: x.rate }))
      : (freq === 'weekly' ? d?.charts.weekly : d?.charts.monthly)?.map((x) => ({ label: freq === 'weekly' ? `Sem. ${short(x.period)}` : `${MONTHS[Number(x.period.slice(5, 7)) - 1]}/${x.period.slice(2, 4)}`, Presentes: x.present, Faltas: x.absent, Atrasos: x.late, rate: x.rate }));

  return (
    <>
      <PageHeader
        title={`${greeting(tz)}, ${user!.name.split(' ')[0]}`}
        description="Situação do escritório em tempo real e indicadores do período."
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex gap-1 rounded-xl border border-line bg-card p-1">
              {presets.map((p) => (
                <button key={p.label} onClick={() => (setFrom(p.from), setTo(p.to))} className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${from === p.from && to === p.to ? 'bg-primary-soft text-fg' : 'text-muted hover:text-fg'}`}>{p.label}</button>
              ))}
            </div>
            <Input type="date" aria-label="Data inicial" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} wrapperClassName="w-40" />
            <Input type="date" aria-label="Data final" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} wrapperClassName="w-40" />
            <DepartmentSelect aria-label="Departamento" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} wrapperClassName="w-52" />
          </div>
        }
      />
      {user!.company.isDemo && <Alert tone="warning" className="mb-6" title="Ambiente de demonstração">Colaboradores e marcações são fictícios (origem “Demonstração”). O terminal Hikvision real ainda não foi identificado.</Alert>}
      {q.isError ? (
        <Card><ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /></Card>
      ) : !d ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
      ) : (
        <>
          <section aria-label="Indicadores" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Colaboradores" value={d.indicators.totalEmployees} hint={`${d.indicators.expectedToday} com jornada hoje`} icon={Users} />
            <StatCard label="Presentes hoje" value={d.indicators.presentToday} hint="Com ao menos uma marcação" icon={UserCheck} tone="success" />
            <StatCard label="Ausentes" value={d.indicators.absentToday} hint="Sem marcação após o horário" icon={CalendarX2} tone="danger" />
            <StatCard label="Atrasados" value={d.indicators.lateToday} hint="Além da tolerância" icon={AlarmClock} tone="warning" />
            <StatCard label="Em intervalo" value={d.indicators.onBreak} icon={Coffee} tone="neutral" />
            <StatCard label="Sem entrada registrada" value={d.indicators.noEntry} hint="Antes do horário de entrada" icon={LogIn} tone="neutral" />
            <StatCard label="Horas trabalhadas hoje" value={hoursLabel(d.indicators.workedTodayMinutes)} icon={Clock3} />
            <StatCard label="Horas extras no período" value={hoursLabel(d.indicators.overtimePeriodMinutes)} hint={`${fmtDate(d.period.from)} a ${fmtDate(d.period.to)}`} icon={TimerReset} tone="primary" />
            <StatCard label="Banco de horas (total)" value={hoursLabel(d.indicators.timeBankTotalMinutes)} hint="Soma dos saldos" icon={Hourglass} tone={d.indicators.timeBankTotalMinutes < 0 ? 'danger' : 'success'} />
            <Link to="/ocorrencias" className="block"><StatCard label="Ocorrências pendentes" value={d.indicators.pendingOccurrences} hint="Aguardando análise" icon={TriangleAlert} tone="warning" /></Link>
          </section>

          <section aria-label="Gráficos" className="mt-6 grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="Frequência" description="Presenças, faltas e atrasos em dias de jornada prevista" actions={<Tabs value={freq} onChange={setFreq} items={[{ value: 'daily', label: 'Diária' }, { value: 'weekly', label: 'Semanal' }, { value: 'monthly', label: 'Mensal' }]} />} />
              <div className="h-72 p-4">
                {freqData?.length ? (
                  <ResponsiveContainer>
                    <BarChart data={freqData} barGap={2}>
                      <CartesianGrid stroke={C.grid} vertical={false} />
                      <XAxis dataKey="label" {...axis} />
                      <YAxis {...axis} allowDecimals={false} width={32} />
                      <Tooltip {...tooltip} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Presentes" fill={C.blue} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Atrasos" fill={C.amber} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Faltas" fill={C.red} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <EmptyState icon={Clock3} title="Sem dias de jornada no período" />}
              </div>
            </Card>
            <Card>
              <CardHeader title="Comparativo por departamento" description="Taxa de presença (%) no período" />
              <div className="h-72 p-4">
                <ResponsiveContainer>
                  <BarChart data={d.charts.byDepartment.map((x) => ({ name: x.name, Presença: x.rate ?? 0 }))} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid stroke={C.grid} horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} {...axis} />
                    <YAxis type="category" dataKey="name" {...axis} width={110} />
                    <Tooltip {...tooltip} formatter={(v) => `${v}%`} />
                    <Bar dataKey="Presença" fill={C.green} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardHeader title="Histórico de atrasos" description="Colaboradores atrasados por dia" />
              <div className="h-60 p-4">
                <ResponsiveContainer>
                  <AreaChart data={d.charts.daily.filter((x) => x.expected > 0).map((x) => ({ label: short(x.date), Atrasos: x.late }))}>
                    <CartesianGrid stroke={C.grid} vertical={false} />
                    <XAxis dataKey="label" {...axis} />
                    <YAxis {...axis} allowDecimals={false} width={28} />
                    <Tooltip {...tooltip} />
                    <Area type="monotone" dataKey="Atrasos" stroke={C.amber} fill={C.amber} fillOpacity={0.15} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardHeader title="Histórico de faltas" description="Dias sem marcação (a classificar na análise)" />
              <div className="h-60 p-4">
                <ResponsiveContainer>
                  <LineChart data={d.charts.daily.filter((x) => x.expected > 0).map((x) => ({ label: short(x.date), Faltas: x.absent }))}>
                    <CartesianGrid stroke={C.grid} vertical={false} />
                    <XAxis dataKey="label" {...axis} />
                    <YAxis {...axis} allowDecimals={false} width={28} />
                    <Tooltip {...tooltip} />
                    <Line type="monotone" dataKey="Faltas" stroke={C.red} strokeWidth={2} dot={{ r: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardHeader title="Horas extras por colaborador" description="Maiores totais no período" />
              <div className="h-60 p-4">
                {d.charts.overtimeByEmployee.length ? (
                  <ResponsiveContainer>
                    <BarChart data={d.charts.overtimeByEmployee.map((x) => ({ name: x.name.replace(' (DEMO)', '').split(' ')[0], horas: Math.round((x.minutes / 60) * 10) / 10 }))}>
                      <CartesianGrid stroke={C.grid} vertical={false} />
                      <XAxis dataKey="name" {...axis} interval={0} angle={-20} height={40} textAnchor="end" />
                      <YAxis {...axis} width={28} />
                      <Tooltip {...tooltip} formatter={(v) => `${v} h`} />
                      <Bar dataKey="horas" fill={C.blue} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <EmptyState icon={TimerReset} title="Nenhuma hora extra no período" />}
              </div>
            </Card>
          </section>

          <section aria-label="Atividades recentes" className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <Card>
              <CardHeader title="Últimas marcações" />
              <ul className="divide-y divide-line">
                {d.recent.records.length ? d.recent.records.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <span className="min-w-0 truncate">{r.employee}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted"><Badge>{ORIGIN_LABELS[r.origin]}</Badge>{formatDateTime(r.at, tz)}</span>
                  </li>
                )) : <li className="px-5 py-6 text-sm text-muted">Nenhuma marcação recebida.</li>}
              </ul>
            </Card>
            <Card>
              <CardHeader title="Alterações administrativas" />
              <ul className="divide-y divide-line">
                {d.recent.adminChanges.length ? d.recent.adminChanges.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <span className="min-w-0 truncate">{AUDIT_ACTION_LABELS[a.action] ?? a.action} · <span className="text-muted">{ENTITY_LABELS[a.entity] ?? a.entity}</span></span>
                    <span className="shrink-0 text-xs text-muted">{a.user} · {formatRelative(a.at)}</span>
                  </li>
                )) : <li className="px-5 py-6 text-sm text-muted">Nenhuma alteração registrada.</li>}
              </ul>
            </Card>
            <Card>
              <CardHeader title="Justificativas e importações" />
              <ul className="divide-y divide-line text-sm">
                {d.recent.justifications.map((j) => (
                  <li key={j.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <span className="min-w-0 truncate">{j.employee} · <span className="text-muted">{OCCURRENCE_TYPES[j.type]}</span></span>
                    <Badge tone={REVIEW_STATUS[j.status]?.tone}>{REVIEW_STATUS[j.status]?.label}</Badge>
                  </li>
                ))}
                {d.recent.imports.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <span className="min-w-0 truncate">{i.fileName}</span>
                    <span className="shrink-0 text-xs text-muted">{i.imported}/{i.total} importadas · {formatRelative(i.at)}</span>
                  </li>
                ))}
                {!d.recent.justifications.length && !d.recent.imports.length && <li className="px-5 py-6 text-muted">Nenhuma justificativa ou importação recente.</li>}
              </ul>
            </Card>
          </section>

          <Card className="mt-6">
            <CardHeader title="Status do equipamento" description="Somente informações efetivamente recebidas — nenhum equipamento é exibido como conectado sem comunicação real." actions={<Link to="/equipamentos" className="text-sm text-primary hover:underline">Gerenciar</Link>} />
            <div className="grid gap-px bg-line md:grid-cols-2">
              {d.devices.map((dev) => (
                <div key={dev.id} className="bg-card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 place-items-center rounded-xl bg-elevated text-muted"><Fingerprint className="size-5" /></span>
                      <div>
                        <p className="font-medium">{dev.name} {dev.isDemo && <Badge tone="warning">Demonstração</Badge>}</p>
                        <p className="text-xs text-muted">{dev.manufacturer} · {dev.model ?? 'modelo não identificado'}</p>
                      </div>
                    </div>
                    <Badge tone={DEVICE_STATUS[dev.status]?.tone} dot>{DEVICE_STATUS[dev.status]?.label}</Badge>
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                    <div><dt className="text-xs text-subtle">Última comunicação</dt><dd>{dev.lastCommunicationAt ? formatRelative(dev.lastCommunicationAt) : '—'}</dd></div>
                    <div><dt className="text-xs text-subtle">Última sincronização</dt><dd>{dev.lastSyncAt ? formatRelative(dev.lastSyncAt) : '—'}</dd></div>
                    <div><dt className="text-xs text-subtle">Registros recebidos</dt><dd className="tabular">{dev.events}</dd></div>
                  </dl>
                  {dev.lastError && <p className="mt-3 rounded-lg bg-elevated px-3 py-2 text-xs text-muted">{dev.lastError}</p>}
                </div>
              ))}
            </div>
            {d.recent.syncProblems.length > 0 && (
              <div className="border-t border-line p-5">
                <p className="mb-2 text-sm font-medium">Problemas de sincronização</p>
                <ul className="space-y-1 text-sm text-muted">{d.recent.syncProblems.map((p, i) => <li key={i}>• {p.device}: {p.message}</li>)}</ul>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
