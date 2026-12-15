import { useQuery } from '@tanstack/react-query';
import { Clock3 } from 'lucide-react';
import { useState } from 'react';
import { AttendanceBadge, DepartmentSelect, EmployeeSelect, Minutes, Tabs } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/cn';
import { ATTENDANCE_STATUS, ORIGIN_LABELS } from '@/lib/labels';
import { addDaysISO, fmtDate, todayISO, weekdayOf } from '@/lib/time';
import { attendanceService } from '@/services/modules.service';
import { DayDetailDrawer } from './DayDetailDrawer';
import { MonthView } from './MonthView';

export function AttendancePage() {
  const { user } = useAuth();
  const today = todayISO(user!.company.timezone);
  const [view, setView] = useState<'daily' | 'monthly'>('daily');
  const [from, setFrom] = useState(addDaysISO(today, -6));
  const [to, setTo] = useState(today);
  const [employeeId, setEmployeeId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('');
  const [origin, setOrigin] = useState('');
  const [page, setPage] = useState(1);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [monthEmp, setMonthEmp] = useState('');
  const [open, setOpen] = useState<{ e: string; d: string } | null>(null);
  const q = useQuery({
    queryKey: ['attendance', from, to, employeeId, departmentId, status, origin, page],
    queryFn: () => attendanceService.days({ from, to, employeeId, departmentId, status, origin, page, pageSize: 25 }),
    enabled: view === 'daily',
    placeholderData: (p) => p,
  });
  const r = <T,>(f: (v: T) => void) => (v: T) => (f(v), setPage(1));

  return (
    <>
      <PageHeader title="Controle de ponto" description="Marcações apuradas por dia. Clique em uma linha para ver as marcações originais e registrar correções."
        actions={<Tabs value={view} onChange={setView} items={[{ value: 'daily', label: 'Visão diária' }, { value: 'monthly', label: 'Visão mensal' }]} />} />
      {view === 'daily' ? (
        <Card>
          <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-3 xl:grid-cols-6">
            <Input type="date" label="Data inicial" value={from} max={to} onChange={(e) => e.target.value && r(setFrom)(e.target.value)} />
            <Input type="date" label="Data final" value={to} min={from} max={today} onChange={(e) => e.target.value && r(setTo)(e.target.value)} />
            <EmployeeSelect label="Colaborador" value={employeeId} onChange={(e) => r(setEmployeeId)(e.target.value)} />
            <DepartmentSelect label="Departamento" value={departmentId} onChange={(e) => r(setDepartmentId)(e.target.value)} />
            <Select label="Situação" value={status} onChange={(e) => r(setStatus)(e.target.value)}>
              <option value="">Todas</option>
              {Object.entries(ATTENDANCE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
            <Select label="Origem" value={origin} onChange={(e) => r(setOrigin)(e.target.value)}>
              <option value="">Todas</option>
              {Object.entries(ORIGIN_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </div>
          {q.isLoading ? <div className="space-y-2 p-5">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
            : q.isError ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
            : !q.data!.data.length ? <EmptyState icon={Clock3} title="Nenhum registro no período" description="Ajuste os filtros." />
            : (
              <>
                <Table aria-label="Marcações">
                  <THead><tr><Th>Colaborador</Th><Th>Data</Th><Th>Entrada</Th><Th>Saída int.</Th><Th>Retorno</Th><Th>Saída</Th><Th className="text-right">Trabalhado</Th><Th className="text-right">Previsto</Th><Th className="text-right">Saldo</Th><Th>Situação</Th><Th className="hidden 2xl:table-cell">Origem</Th></tr></THead>
                  <TBody className={cn(q.isFetching && 'opacity-70')}>
                    {q.data!.data.map((d) => (
                      <Tr key={d.id} className="cursor-pointer" onClick={() => setOpen({ e: d.employeeId, d: d.date })}>
                        <Td><p className="max-w-56 truncate font-medium">{d.employee!.fullName}</p><p className="text-xs text-muted">{d.employee!.registration}</p></Td>
                        <Td className="tabular whitespace-nowrap">{weekdayOf(d.date)} {fmtDate(d.date)}</Td>
                        {[d.columns.entry, d.columns.breakOut, d.columns.breakIn, d.columns.exit].map((v, i) => <Td key={i} className="tabular">{v ?? <span className="text-subtle">—</span>}</Td>)}
                        <Td className="text-right"><Minutes value={d.workedMinutes} /></Td>
                        <Td className="text-right"><Minutes value={d.expectedMinutes} /></Td>
                        <Td className="text-right"><Minutes value={d.balanceMinutes} signed /></Td>
                        <Td><AttendanceBadge status={d.status} inProgress={d.columns.inProgress} /></Td>
                        <Td className="hidden 2xl:table-cell">{d.columns.origins.map((o) => <Badge key={o} className="mr-1">{ORIGIN_LABELS[o]}</Badge>)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
                <Pagination {...q.data!.meta} onChange={setPage} />
              </>
            )}
        </Card>
      ) : (
        <Card>
          <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-3">
            <EmployeeSelect label="Colaborador" allLabel="Selecione" includeInactive value={monthEmp} onChange={(e) => setMonthEmp(e.target.value)} />
            <Input type="month" label="Mês" value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          </div>
          {monthEmp ? <MonthView employeeId={monthEmp} month={month} /> : <EmptyState icon={Clock3} title="Selecione um colaborador" description="A visão mensal mostra o espelho do mês com totais." />}
        </Card>
      )}
      <DayDetailDrawer employeeId={open?.e ?? null} date={open?.d ?? null} onClose={() => setOpen(null)} />
    </>
  );
}
