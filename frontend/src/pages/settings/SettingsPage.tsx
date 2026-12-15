import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Alert, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatCnpj } from '@/lib/format';
import { companySchema, type CompanyForm, type CompanyFormInput } from '@/schemas/settings.schemas';
import { ApiError } from '@/services/api';
import { authService } from '@/services/auth.service';
import { settingsService } from '@/services/system.service';
import { laborService } from '@/services/modules.service';
import type { SettingsResponse } from '@/types/system';

export function SettingsPage() {
  const { can, setUser } = useAuth();
  const canManage = can('settings.manage');
  const toast = useToast();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['settings'], queryFn: settingsService.get });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<CompanyFormInput, unknown, CompanyForm>({ resolver: zodResolver(companySchema) });

  useEffect(() => {
    if (query.data) {
      const c = query.data.company;
      reset({ name: c.name, legalName: c.legalName ?? '', cnpj: formatCnpj(c.cnpj), timezone: c.timezone, justification: '' });
    }
  }, [query.data, reset]);

  const onSubmit = handleSubmit(async (d) => {
    setError(null);
    try {
      await settingsService.updateCompany({ ...d, justification: d.justification || undefined });
      toast.success('Configurações salvas.');
      await qc.invalidateQueries({ queryKey: ['settings'] });
      setUser(await authService.me()); // atualiza fuso/nome exibidos no cabeçalho
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Não foi possível salvar.');
    }
  });

  if (query.isLoading) return <Skeleton className="h-96" />;
  if (query.isError) return <ErrorState message={(query.error as Error).message} onRetry={() => query.refetch()} />;
  const s = query.data!.security;
  const tzOptions = Array.from(new Set([query.data!.company.timezone, ...query.data!.timezones]));

  return (
    <>
      <PageHeader title="Configurações" description="Dados da empresa, fuso horário e políticas de segurança." />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Empresa" description="O fuso horário é usado na apuração das jornadas e na exibição de horários." />
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-5">
            {!canManage && <Alert tone="info">Seu perfil permite apenas consultar estas configurações.</Alert>}
            {error && <Alert tone="error">{error}</Alert>}
            <fieldset disabled={!canManage} className="grid gap-4 sm:grid-cols-2">
              <Input label="Nome de exibição" required error={errors.name?.message} {...register('name')} wrapperClassName="sm:col-span-2" />
              <Input label="Razão social" error={errors.legalName?.message} {...register('legalName')} />
              <Input label="CNPJ" inputMode="numeric" placeholder="00.000.000/0000-00" error={errors.cnpj?.message} {...register('cnpj')} />
              <Select label="Fuso horário" required error={errors.timezone?.message} {...register('timezone')} hint="Padrão inicial: America/Manaus (UTC−4).">
                {tzOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz.replace('_', ' ')}
                  </option>
                ))}
              </Select>
              <Textarea label="Justificativa da alteração" rows={2} hint="Registrada na auditoria." {...register('justification')} wrapperClassName="sm:col-span-2" />
            </fieldset>
            {canManage && (
              <div className="flex gap-2">
                <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
                  Salvar alterações
                </Button>
                <Button variant="ghost" disabled={!isDirty || isSubmitting} onClick={() => query.data && reset()}>
                  Descartar
                </Button>
              </div>
            )}
          </form>
        </Card>

        <LaborRulesCard labor={query.data!.labor} canManage={canManage} />

        <Card>
          <CardHeader title="Segurança" description="Políticas vigentes (definidas no servidor)." />
          <dl className="divide-y divide-line text-sm">
            {[
              ['Hash de senhas', <Badge tone="success">{s.passwordHash}</Badge>],
              ['Validade do token de acesso', `${Math.round(s.accessTokenTtlSeconds / 60)} min`],
              ['Duração máxima da sessão', `${s.refreshTokenTtlDays} dias`],
              ['Expiração por inatividade', `${s.sessionIdleTimeoutMinutes} min`],
              ['Bloqueio após tentativas', `${s.loginMaxAttempts} tentativas`],
              ['Duração do bloqueio', `${s.loginLockMinutes} min`],
              ['Validade do link de redefinição', `${s.passwordResetTtlMinutes} min`],
            ].map(([k, v]) => (
              <div key={k as string} className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-muted">{k}</dt>
                <dd className="tabular text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  );
}

/** Parâmetros legais da jornada (escala 5x2): aplicados na criação/alteração de jornadas. */
function LaborRulesCard({ labor, canManage }: { labor: SettingsResponse['labor']; canManage: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [hours, setHours] = useState(String(labor.maxWeeklyMinutes / 60));
  const [rest, setRest] = useState(String(labor.minWeeklyRestDays));
  const [enforcement, setEnforcement] = useState(labor.enforcement);
  const [justification, setJustification] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await laborService.update({ maxWeeklyMinutes: Math.round(Number(hours) * 60), minWeeklyRestDays: Number(rest), enforcement, justification: justification || undefined });
      toast.success('Parâmetros da jornada salvos.');
      setJustification('');
      qc.invalidateQueries({ queryKey: ['settings'] });
      qc.invalidateQueries({ queryKey: ['schedules'] });
    } catch (e) {
      toast.error('Não foi possível salvar.', e instanceof ApiError ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card className="xl:col-span-2">
      <CardHeader title="Jornada de trabalho — parâmetros legais" description="Escala 5x2 com dois descansos semanais. Novas jornadas e alterações são verificadas contra estes limites." />
      <div className="space-y-4 p-5">
        <Alert tone="info">{labor.reference}</Alert>
        <fieldset disabled={!canManage} className="grid gap-4 sm:grid-cols-3">
          <Select label="Carga semanal máxima" value={hours} onChange={(e) => setHours(e.target.value)}>
            <option value="40">40 horas</option>
            <option value="42">42 horas (período de transição)</option>
            <option value="44">44 horas (regra anterior)</option>
          </Select>
          <Select label="Descansos a cada 7 dias" value={rest} onChange={(e) => setRest(e.target.value)}>
            <option value="2">2 dias (escala 5x2)</option>
            <option value="1">1 dia (escala 6x1)</option>
          </Select>
          <Select label="Quando uma jornada violar" value={enforcement} onChange={(e) => setEnforcement(e.target.value as 'BLOCK' | 'WARN')}>
            <option value="BLOCK">Bloquear o cadastro</option>
            <option value="WARN">Apenas alertar</option>
          </Select>
          <Textarea label="Justificativa" rows={2} value={justification} onChange={(e) => setJustification(e.target.value)} wrapperClassName="sm:col-span-3" hint="Registrada na auditoria." />
        </fieldset>
        {canManage && <Button loading={saving} onClick={save}>Salvar parâmetros</Button>}
      </div>
    </Card>
  );
}
