import { zodResolver } from '@hookform/resolvers/zod';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { PasswordChecklist } from '@/components/ui/PasswordChecklist';
import { changePasswordSchema, type ChangePasswordForm as Form } from '@/schemas/auth.schemas';
import { ApiError } from '@/services/api';
import { authService } from '@/services/auth.service';
import type { CurrentUser } from '@/types/auth';

export function ChangePasswordForm({ onChanged, submitLabel = 'Alterar senha' }: { onChanged: (u: CurrentUser) => void; submitLabel?: string }) {
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });

  const onSubmit = handleSubmit(async (d) => {
    setError(null);
    try {
      const user = await authService.changePassword(d.currentPassword, d.newPassword);
      reset();
      onChanged(user);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Não foi possível alterar a senha.');
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error && <Alert tone="error">{error}</Alert>}
      <Input label="Senha atual" type="password" autoComplete="current-password" icon={<Lock />} error={errors.currentPassword?.message} {...register('currentPassword')} />
      <Input label="Nova senha" type="password" autoComplete="new-password" icon={<Lock />} error={errors.newPassword?.message} {...register('newPassword')} />
      <PasswordChecklist value={watch('newPassword')} />
      <Input label="Confirmar nova senha" type="password" autoComplete="new-password" icon={<Lock />} error={errors.confirm?.message} {...register('confirm')} />
      <div>
        <Button type="submit" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
