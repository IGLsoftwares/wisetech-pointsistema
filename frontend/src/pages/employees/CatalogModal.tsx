import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Tabs } from '@/components/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { ApiError } from '@/services/api';
import { catalogService } from '@/services/modules.service';

/** Departamentos e cargos: padrões + personalizados (sem exclusão: apenas desativação). */
export function CatalogModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [kind, setKind] = useState<'departments' | 'positions'>('departments');
  const [name, setName] = useState('');
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: [kind], queryFn: kind === 'departments' ? catalogService.departments : catalogService.positions, enabled: open });
  const done = () => qc.invalidateQueries({ queryKey: [kind] });
  const err = (e: unknown) => toast.error('Não foi possível salvar.', e instanceof ApiError ? e.message : undefined);
  const create = useMutation({ mutationFn: () => catalogService.create(kind, { name }), onSuccess: () => (setName(''), done(), toast.success('Item criado.')), onError: err });
  const toggle = useMutation({ mutationFn: (v: { id: string; active: boolean }) => catalogService.update(kind, v.id, { active: v.active }), onSuccess: done, onError: err });
  return (
    <Modal open={open} onClose={onClose} title="Departamentos e cargos" description="Itens padrão do sistema e itens personalizados do escritório." size="md">
      <Tabs value={kind} onChange={setKind} items={[{ value: 'departments', label: 'Departamentos' }, { value: 'positions', label: 'Cargos' }]} />
      <form className="mt-4 flex gap-2" onSubmit={(e) => (e.preventDefault(), name.trim().length >= 2 && create.mutate())}>
        <Input aria-label="Nome" placeholder={kind === 'departments' ? 'Novo departamento' : 'Novo cargo'} value={name} onChange={(e) => setName(e.target.value)} wrapperClassName="flex-1" />
        <Button type="submit" loading={create.isPending} disabled={name.trim().length < 2}>Adicionar</Button>
      </form>
      <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
        {q.data?.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <span className={i.active ? '' : 'text-subtle line-through'}>{i.name} {i.isSystem && <Badge>Padrão</Badge>}</span>
            <span className="flex items-center gap-3 text-xs text-muted">{i.employees} colaborador(es)
              <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ id: i.id, active: !i.active })}>{i.active ? 'Desativar' : 'Reativar'}</Button>
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
