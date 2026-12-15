import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { ApiError } from '@/services/api';
import { catalogService, employeesService, schedulesService, type Employee } from '@/services/modules.service';

/** Validação de CPF no cliente apenas para orientar; a API é a fonte oficial. */
export function cpfOk(v: string) {
  const d = v.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}
const maskCpf = (v: string) => v.replace(/\D/g, '').slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
const maskPhone = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3') : d.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').replace(/-$/, ''); };

const schema = z.object({
  fullName: z.string().trim().min(3, 'Informe o nome completo.'),
  cpf: z.string().refine(cpfOk, 'CPF inválido.'),
  registration: z.string().trim().min(1, 'Informe a matrícula.').max(30),
  email: z.union([z.literal(''), z.string().trim().email('E-mail inválido.')]),
  phone: z.string().refine((v) => v === '' || [10, 11].includes(v.replace(/\D/g, '').length), 'Telefone com DDD.'),
  positionId: z.string().min(1, 'Selecione o cargo.'),
  departmentId: z.string().min(1, 'Selecione o departamento.'),
  admissionDate: z.string().min(1, 'Informe a admissão.'),
  scheduleId: z.string().optional(),
  externalDeviceId: z.string().max(64),
  administrativeNotes: z.string().max(2000),
  justification: z.string().max(500).optional(),
});
type Form = z.infer<typeof schema>;

export function EmployeeFormModal({ open, onClose, employee }: { open: boolean; onClose: () => void; employee?: Employee | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const positions = useQuery({ queryKey: ['positions'], queryFn: catalogService.positions, enabled: open });
  const departments = useQuery({ queryKey: ['departments'], queryFn: catalogService.departments, enabled: open });
  const schedules = useQuery({ queryKey: ['schedules'], queryFn: schedulesService.list, enabled: open && !employee });
  const { register, handleSubmit, reset, setValue, setError: setFieldError, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    setError(null);
    reset(employee
      ? { fullName: employee.fullName, cpf: maskCpf(employee.cpf), registration: employee.registration, email: employee.email ?? '', phone: maskPhone(employee.phone ?? ''), positionId: employee.position.id, departmentId: employee.department.id, admissionDate: employee.admissionDate, externalDeviceId: employee.externalDeviceId ?? '', administrativeNotes: employee.administrativeNotes ?? '', justification: '' }
      : { fullName: '', cpf: '', registration: '', email: '', phone: '', positionId: '', departmentId: '', admissionDate: '', scheduleId: '', externalDeviceId: '', administrativeNotes: '' });
  }, [open, employee, reset]);

  const onSubmit = handleSubmit(async (f) => {
    setError(null);
    const body: Record<string, unknown> = { ...f, cpf: f.cpf.replace(/\D/g, ''), phone: f.phone.replace(/\D/g, ''), email: f.email || null, externalDeviceId: f.externalDeviceId || null, scheduleId: f.scheduleId || undefined };
    try {
      if (employee) { delete body.scheduleId; await employeesService.update(employee.id, { ...body, justification: f.justification || undefined }); }
      else { delete body.justification; await employeesService.create(body); }
      toast.success(employee ? 'Colaborador atualizado.' : 'Colaborador cadastrado.');
      qc.invalidateQueries({ queryKey: ['employees'] });
      qc.invalidateQueries({ queryKey: ['employee'] });
      qc.invalidateQueries({ queryKey: ['employee-options'] });
      onClose();
    } catch (e) {
      if (e instanceof ApiError) for (const [k, m] of Object.entries(e.fieldErrors)) setFieldError(k as keyof Form, { message: m });
      setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.');
    }
  });

  return (
    <Modal open={open} onClose={onClose} busy={isSubmitting} size="lg" title={employee ? 'Editar colaborador' : 'Novo colaborador'} description="Dados cadastrais e vínculo com a jornada e o equipamento de ponto."
      footer={<><Button variant="ghost" onClick={onClose} disabled={isSubmitting}>Cancelar</Button><Button type="submit" form="employee-form" loading={isSubmitting}>{employee ? 'Salvar alterações' : 'Cadastrar'}</Button></>}>
      <form id="employee-form" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {error && <Alert tone="error" className="sm:col-span-2">{error}</Alert>}
        <Input label="Nome completo" required error={errors.fullName?.message} {...register('fullName')} wrapperClassName="sm:col-span-2" />
        <Input label="CPF" required inputMode="numeric" placeholder="000.000.000-00" error={errors.cpf?.message} {...register('cpf', { onChange: (e) => setValue('cpf', maskCpf(e.target.value)) })} />
        <Input label="Matrícula" required error={errors.registration?.message} {...register('registration')} />
        <Input label="E-mail" type="email" error={errors.email?.message} {...register('email')} />
        <Input label="Telefone" inputMode="tel" placeholder="(92) 90000-0000" error={errors.phone?.message} {...register('phone', { onChange: (e) => setValue('phone', maskPhone(e.target.value)) })} />
        <Select label="Cargo" required error={errors.positionId?.message} {...register('positionId')}>
          <option value="">Selecione</option>
          {positions.data?.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select label="Departamento" required error={errors.departmentId?.message} {...register('departmentId')}>
          <option value="">Selecione</option>
          {departments.data?.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Input label="Data de admissão" type="date" required error={errors.admissionDate?.message} {...register('admissionDate')} />
        {!employee ? (
          <Select label="Jornada vinculada" hint="Válida a partir da admissão." {...register('scheduleId')}>
            <option value="">Definir depois</option>
            {schedules.data?.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        ) : <div />}
        <Input label="Identificador no equipamento (Hikvision)" hint="employeeNo cadastrado no terminal de ponto." error={errors.externalDeviceId?.message} {...register('externalDeviceId')} />
        <div />
        <Textarea label="Observações administrativas" rows={2} {...register('administrativeNotes')} wrapperClassName="sm:col-span-2" />
        {employee && <Textarea label="Justificativa da alteração" rows={2} hint="Registrada na auditoria." {...register('justification')} wrapperClassName="sm:col-span-2" />}
      </form>
    </Modal>
  );
}
