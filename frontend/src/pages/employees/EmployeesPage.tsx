import { useQuery } from '@tanstack/react-query';
import { Plus, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DepartmentSelect } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/Table';
import { useAuth } from '@/contexts/AuthContext';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { EMPLOYEE_STATUS } from '@/lib/labels';
import { fmtDate } from '@/lib/time';
import { catalogService, employeesService } from '@/services/modules.service';
import { CatalogModal } from './CatalogModal';
import { EmployeeFormModal } from './EmployeeForm';

export function EmployeesPage() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [positionId, setPositionId] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [catalog, setCatalog] = useState(false);
  const s = useDebounce(search.trim(), 300);
  const positions = useQuery({ queryKey: ['positions'], queryFn: catalogService.positions });
  const q = useQuery({ queryKey: ['employees', s, departmentId, positionId, status, page], queryFn: () => employeesService.list({ search: s, departmentId, positionId, status, page, pageSize: 15 }), placeholderData: (p) => p });
  const reset = <T,>(fn: (v: T) => void) => (v: T) => (fn(v), setPage(1));

  return (
    <>
      <PageHeader title="Colaboradores" description="Cadastro, jornada vinculada e identificação no equipamento de ponto."
        actions={can('employees.write') && <><Button variant="secondary" onClick={() => setCatalog(true)}>Departamentos e cargos</Button><Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Novo colaborador</Button></>} />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <Input aria-label="Pesquisar" placeholder="Nome, matrícula, CPF ou e-mail" icon={<Search />} value={search} onChange={(e) => reset(setSearch)(e.target.value)} wrapperClassName="min-w-60 flex-1" />
          <DepartmentSelect aria-label="Departamento" value={departmentId} onChange={(e) => reset(setDepartmentId)(e.target.value)} wrapperClassName="w-48" />
          <Select aria-label="Cargo" value={positionId} onChange={(e) => reset(setPositionId)(e.target.value)} wrapperClassName="w-48">
            <option value="">Todos os cargos</option>
            {positions.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Select aria-label="Situação" value={status} onChange={(e) => reset(setStatus)(e.target.value)} wrapperClassName="w-40">
            <option value="">Todas as situações</option>
            <option value="ACTIVE">Ativos</option>
            <option value="ON_LEAVE">Afastados</option>
            <option value="INACTIVE">Inativos</option>
          </Select>
        </div>
        {q.isLoading ? <div className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
          : q.isError ? <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />
          : !q.data!.data.length ? <EmptyState icon={Users} title="Nenhum colaborador encontrado" description="Ajuste a pesquisa ou os filtros." />
          : (
            <>
              <Table aria-label="Colaboradores">
                <THead><tr><Th>Colaborador</Th><Th>Matrícula</Th><Th className="hidden lg:table-cell">Cargo · Departamento</Th><Th className="hidden md:table-cell">Jornada</Th><Th className="hidden xl:table-cell">Admissão</Th><Th>Situação</Th></tr></THead>
                <TBody className={cn(q.isFetching && 'opacity-70')}>
                  {q.data!.data.map((e) => (
                    <Tr key={e.id}>
                      <Td>
                        <Link to={`/colaboradores/${e.id}`} className="flex items-center gap-3 hover:underline underline-offset-2">
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-elevated text-xs font-semibold text-muted">{initials(e.fullName)}</span>
                          <span className="min-w-0"><span className="block truncate font-medium">{e.fullName}</span><span className="block truncate text-xs text-muted">{e.email ?? '—'}</span></span>
                        </Link>
                      </Td>
                      <Td className="tabular whitespace-nowrap">{e.registration}</Td>
                      <Td className="hidden text-muted lg:table-cell">{e.position.name} · {e.department.name}</Td>
                      <Td className="hidden md:table-cell">{e.currentSchedule ? e.currentSchedule.name : <Badge tone="warning">Sem jornada</Badge>}</Td>
                      <Td className="tabular hidden text-muted xl:table-cell">{fmtDate(e.admissionDate)}</Td>
                      <Td><Badge tone={EMPLOYEE_STATUS[e.status].tone} dot>{EMPLOYEE_STATUS[e.status].label}</Badge></Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
              <Pagination {...q.data!.meta} onChange={setPage} />
            </>
          )}
      </Card>
      <EmployeeFormModal open={creating} onClose={() => setCreating(false)} />
      <CatalogModal open={catalog} onClose={() => setCatalog(false)} />
    </>
  );
}
