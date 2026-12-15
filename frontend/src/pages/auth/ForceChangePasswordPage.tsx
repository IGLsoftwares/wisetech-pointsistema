import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { ChangePasswordForm } from '@/components/forms/ChangePasswordForm';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { AuthLayout } from '@/layouts/AuthLayout';

/** Troca de senha obrigatória (primeiro acesso ou senha temporária definida pelo administrador). */
export function ForceChangePasswordPage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  return (
    <AuthLayout>
      <h2 className="text-2xl font-semibold tracking-tight">Defina sua senha</h2>
      <p className="mt-1.5 text-sm text-muted">Olá, {user?.name}. Antes de continuar, crie uma senha pessoal.</p>
      <Alert tone="info" className="my-6">
        Sua senha atual é temporária. A nova senha não será compartilhada com ninguém, nem com o administrador.
      </Alert>
      <ChangePasswordForm
        submitLabel="Salvar e continuar"
        onChanged={(u) => {
          setUser(u);
          toast.success('Senha definida com sucesso.');
          navigate('/dashboard', { replace: true });
        }}
      />
      <Button variant="ghost" className="mt-6" icon={<LogOut className="size-4" />} onClick={() => logout().then(() => navigate('/login', { replace: true }))}>
        Sair
      </Button>
    </AuthLayout>
  );
}
