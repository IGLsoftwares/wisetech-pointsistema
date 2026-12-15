import { Compass, Lock } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';
import { Card } from '@/components/ui/Card';

export function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        icon={Compass}
        title="Página não encontrada"
        description="O endereço acessado não existe ou foi movido."
        action={
          <Link to="/dashboard">
            <Button variant="secondary">Ir para o dashboard</Button>
          </Link>
        }
      />
    </Card>
  );
}

export function ForbiddenPage() {
  return (
    <Card>
      <EmptyState
        icon={Lock}
        title="Acesso restrito"
        description="Seu perfil não possui permissão para acessar esta área. Solicite acesso ao administrador do sistema."
        action={
          <Link to="/dashboard">
            <Button variant="secondary">Voltar ao dashboard</Button>
          </Link>
        }
      />
    </Card>
  );
}

/** Tela exibida quando ocorre um erro inesperado de renderização em uma rota. */
export function RouteErrorPage() {
  return (
    <div className="grid min-h-full place-items-center p-6">
      <Card className="max-w-md">
        <EmptyState
          icon={Compass}
          title="Algo deu errado"
          description="Ocorreu um erro inesperado ao exibir esta página. Recarregue para tentar novamente; se persistir, informe o suporte WiseTech."
          action={<Button onClick={() => window.location.reload()}>Recarregar página</Button>}
        />
      </Card>
    </div>
  );
}
