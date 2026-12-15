import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Mail, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { AuthLayout } from '@/layouts/AuthLayout';
import { forgotSchema, type ForgotForm } from '@/schemas/auth.schemas';
import { ApiError } from '@/services/api';
import { authService } from '@/services/auth.service';

export function ForgotPasswordPage() {
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      const res = await authService.forgotPassword(email);
      setSent(res.message);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Não foi possível enviar a solicitação.');
    }
  });

  return (
    <AuthLayout>
      <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> Voltar ao login
      </Link>
      <h2 className="text-2xl font-semibold tracking-tight">Recuperar senha</h2>
      <p className="mt-1.5 text-sm text-muted">Informe seu e-mail. Enviaremos um link temporário para criar uma nova senha.</p>
      {sent ? (
        <div className="mt-8 rounded-2xl border border-line bg-card p-6 text-center">
          <MailCheck className="mx-auto size-8 text-success" aria-hidden />
          <p className="mt-3 font-medium">Verifique seu e-mail</p>
          <p className="mt-1 text-sm text-muted">{sent}</p>
          <Link to="/login" className="mt-5 inline-block text-sm text-primary hover:underline">
            Voltar ao login
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Input label="E-mail" type="email" autoComplete="email" icon={<Mail />} error={errors.email?.message} {...register('email')} />
          <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
            Enviar link de redefinição
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
