import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AttendanceBadge, Minutes } from '@/components/shared';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { cn } from '@/lib/cn';
import { fmtDate, weekdayOf } from '@/lib/time';
import { attendanceService } from '@/services/modules.service';
import { DayDetailDrawer } from './DayDetailDrawer';

/** Visão mensal (espelho) de um colaborador. Valores calculados exclusivamente pela API. */
export function MonthView({ employeeId, month }: { employeeId: string; month: string }) {
  const q = useQuery({ queryKey: ['month', employeeId, month], queryFn: () => attendanceService.month(employeeId, month), enabled: !!employeeId });
  const [open, setOpen] = useState<string | null>(null);
  if (q.isLoading) return <div className="space-y-2 p-5">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div>;
  if (q.isError) return <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />;
  const m = q.data!;
  const t = m.totals;
  return (
    <>
      <div className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4 lg:grid-cols-7">
        {[['Previsto', t.expectedMinutes], ['Trabalhado', t.workedMinutes], ['Atrasos', t.lateMinutes], ['Saídas antecipadas', t.earlyLeaveMinutes], ['Horas extras', t.overtimeMinutes], ['Noturno', t.nightMinutes]].map(([l, v]) => (
          <div key={l as string} className="bg-card px-4 py-3"><p className="text-xs text-muted">{l}</p><p className="font-semibold"><Minutes value={v as number} /></p></div>
        ))}
        <div className="bg-card px-4 py-3"><p className="text-xs text-muted">Saldo do mês</p><p className="font-semibold"><Minutes value={t.balanceMinutes} signed /></p></div>
      </div>
      <Table aria-label="Espelho do mês">
        <THead><tr><Th>Data</Th><Th>Entrada</Th><Th>Saída int.</Th><Th>Retorno</Th><Th>Saída</Th><Th className="text-right">Previsto</Th><Th className="text-right">Trabalhado</Th><Th className="text-right">Saldo</Th><Th>Situação</Th></tr></THead>
        <TBody>
          {m.days.map((d) => (
            <Tr key={d.date} className={cn('cursor-pointer', (d.status === 'DAY_OFF' || d.status === 'HOLIDAY') && 'text-muted')} onClick={() => setOpen(d.date)}>
              <Td className="tabular whitespace-nowrap">{weekdayOf(d.date)} {fmtDate(d.date).slice(0, 5)}</Td>
              {[d.columns.entry, d.columns.breakOut, d.columns.breakIn, d.columns.exit].map((v, i) => <Td key={i} className="tabular">{v ?? <span className="text-subtle">—</span>}</Td>)}
              <Td className="text-right"><Minutes value={d.expectedMinutes} /></Td>
              <Td className="text-right"><Minutes value={d.workedMinutes} /></Td>
              <Td className="text-right"><Minutes value={d.balanceMinutes} signed /></Td>
              <Td><AttendanceBadge status={d.status} inProgress={d.columns.inProgress} /></Td>
            </Tr>
          ))}
          {!m.days.length && <tr><td colSpan={9} className="px-5 py-10 text-center text-sm text-muted">Sem apuração neste mês (antes da admissão ou mês futuro).</td></tr>}
        </TBody>
      </Table>
      <DayDetailDrawer employeeId={open ? employeeId : null} date={open} onClose={() => setOpen(null)} />
    </>
  );
}
