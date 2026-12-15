import { useQuery } from '@tanstack/react-query';
import { CalendarCheck2 } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DepartmentSelect, Minutes } from '@/components/shared';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { todayISO } from '@/lib/time';
import { reportsService } from '@/services/modules.service';

/** Apuração de frequência por colaborador no período (dados do relatório oficial do back-end). */
export function FrequencyPage() {
  const { user } = useAuth();
  const today = todayISO(user!.company.timezone);
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [departmentId, setDepartmentId] = useState('');
  const q = useQuery({ queryKey: ['frequency', from, to, departmentId], queryFn: () => reportsService.preview('geral', { from, to, departmentId }) });
  const rows = (q.data?.sections[0]?.rows ?? []) as Record<string, string | number>[];
  const rate = (v: unknown) => Number(String(v).replace('%', '').replace(',', '.')) || 0;

  return (
    <>
      <PageHeader title="Frequência" description="Dias previstos, trabalhados, faltas, atrasos e saldo por colaborador no período."
        actions={<div className="flex flex-wrap gap-2"><Input type="date" aria-label="De" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} wrapperClassName="w-40" /><Input type="date" aria-label="Até" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} wrapperClassName="w-40" /><DepartmentSelect aria-label="Departamento" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} wrapperClassName="w-52" /></div>} />
      {q.isLoading ? <Skeleton className="h-96" /> : q.isError ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} /> : !rows.length ? <Card><EmptyState icon={CalendarCheck2} title="Nenhum colaborador no período" /></Card> : (
        <>
          <Card className="mb-6">
            <CardHeader title="Taxa de presença por colaborador" description="Dias trabalhados ÷ dias de jornada prevista" />
            <div className="h-72 p-4">
              <ResponsiveContainer>
                <BarChart data={rows.map((r) => ({ name: String(r.name).replace(' (DEMO)', '').split(' ')[0], taxa: rate(r.rate) }))}>
                  <CartesianGrid stroke="var(--wtp-line)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--wtp-muted)" fontSize={11} tickLine={false} axisLine={false} interval={0} angle={-30} height={50} textAnchor="end" />
                  <YAxis domain={[0, 100]} stroke="var(--wtp-muted)" fontSize={11} tickLine={false} axisLine={false} width={32} />
                  <Tooltip formatter={(v) => `${v}%`} contentStyle={{ background: 'var(--wtp-card)', border: '1px solid var(--wtp-line-strong)', borderRadius: 12, fontSize: 12 }} cursor={{ fill: 'var(--wtp-elevated)' }} />
                  <Bar dataKey="taxa" fill="var(--wtp-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card>
            <Table aria-label="Frequência">
              <THead><tr><Th>Colaborador</Th><Th className="hidden md:table-cell">Departamento</Th><Th className="text-right">Previstos</Th><Th className="text-right">Trabalhados</Th><Th className="text-right">Faltas</Th><Th className="text-right">Atrasos</Th><Th className="text-right">Trabalhado</Th><Th className="text-right">Extras</Th><Th className="text-right">Saldo</Th><Th className="text-right">Frequência</Th></tr></THead>
              <TBody>
                {rows.map((r) => (
                  <Tr key={String(r.registration)}>
                    <Td><p className="font-medium">{r.name}</p><p className="text-xs text-muted">{r.registration}</p></Td>
                    <Td className="hidden text-muted md:table-cell">{r.department}</Td>
                    <Td className="tabular text-right">{r.expectedDays}</Td><Td className="tabular text-right">{r.workedDays}</Td>
                    <Td className="tabular text-right">{r.absences}</Td><Td className="tabular text-right">{r.lateDays}</Td>
                    <Td className="text-right"><Minutes value={Number(r.worked)} /></Td><Td className="text-right"><Minutes value={Number(r.overtime)} /></Td>
                    <Td className="text-right"><Minutes value={Number(r.balance)} signed /></Td><Td className="tabular text-right font-medium">{r.rate}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </Card>
        </>
      )}
    </>
  );
}
