import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Lock } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { PasswordChecklist } from '@/components/ui/PasswordChecklist';
import { AuthLayout } from '@/layouts/AuthLayout';
import { resetSchema, type ResetForm } from '@/schemas/auth.schemas';
import { ApiError } from '@/services/api';
import { authService } from '@/services/auth.service';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } });

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null);
    try {
      await authService.resetPassword(token, password);
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Não foi possível redefinir a senha.');
    }
  });

  return (
    <AuthLayout>
      <h2 className="text-2xl font-semibold tracking-tight">Criar nova senha</h2>
      {!token ? (
        <Alert tone="error" className="mt-6" title="Link inválido">
          O link de redefinição está incompleto. <Link to="/recuperar-senha" className="text-primary hover:underline">Solicite um novo link</Link>.
        </Alert>
      ) : done ? (
        <div className="mt-8 rounded-2xl border border-line bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto size-8 text-success" aria-hidden />
          <p className="mt-3 font-medium">Senha redefinida</p>
          <p className="mt-1 text-sm text-muted">Por segurança, todas as sessões anteriores foram encerradas.</p>
          <Link to="/login" className="mt-5 inline-block text-sm text-primary hover:underline">
            Ir para o login
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-4">
          {error && (
            <Alert tone="error">
              {error} <Link to="/recuperar-senha" className="text-primary hover:underline">Solicitar novo link</Link>
            </Alert>
          )}
          <Input label="Nova senha" type="password" autoComplete="new-password" icon={<Lock />} error={errors.password?.message} {...register('password')} />
          <PasswordChecklist value={watch('password')} />
          <Input label="Confirmar nova senha" type="password" autoComplete="new-password" icon={<Lock />} error={errors.confirm?.message} {...register('confirm')} />
          <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
            Redefinir senha
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
