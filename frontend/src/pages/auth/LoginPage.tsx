import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { useAuth } from '@/contexts/AuthContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { loginSchema, type LoginForm } from '@/schemas/auth.schemas';
import { ApiError } from '@/services/api';

export function LoginPage() {
  const { login, sessionEndedReason } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<{ message: string; locked?: boolean } | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null);
    try {
      const user = await login(email, password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(user.mustChangePassword ? '/alterar-senha' : from && from !== '/login' ? from : '/dashboard', { replace: true });
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      setError({ message: err?.message ?? 'Não foi possível entrar. Tente novamente.', locked: err?.code === 'ACCOUNT_LOCKED' });
    }
  });

  return (
    <AuthLayout>
      <h2 className="text-2xl font-semibold tracking-tight">Entrar</h2>
      <p className="mt-1.5 text-sm text-muted">Acesso restrito a administradores e equipe de RH.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-4" aria-label="Formulário de login">
        {sessionEndedReason && !error && <Alert tone="info">{sessionEndedReason}</Alert>}
        {error && (
          <Alert tone={error.locked ? 'warning' : 'error'} title={error.locked ? 'Acesso bloqueado temporariamente' : undefined}>
            {error.message}
          </Alert>
        )}
        <Input label="E-mail" type="email" autoComplete="username" placeholder="seu.email@empresa.com.br" icon={<Mail />} error={errors.email?.message} {...register('email')} />
        <Input label="Senha" type="password" autoComplete="current-password" placeholder="••••••••••" icon={<Lock />} error={errors.password?.message} {...register('password')} />
        <div className="-mt-1 flex justify-end">
          <Link to="/recuperar-senha" className="text-sm text-primary hover:underline">
            Esqueci minha senha
          </Link>
        </div>
        <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
          Entrar
        </Button>
      </form>
      <p className="mt-8 text-center text-xs text-subtle">Conexão protegida. Tentativas de acesso são registradas.</p>
    </AuthLayout>
  );
}
