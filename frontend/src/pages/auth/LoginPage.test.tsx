import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { jsonResponse, renderWithProviders, adminUser } from '@/test/utils';
import { LoginPage } from './LoginPage';

describe('LoginPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup(loginResponse: Response) {
    const fetchMock = vi.fn(async (url: string) => (url.endsWith('/auth/refresh') ? jsonResponse(401, { code: 'NO_SESSION' }) : loginResponse));
    vi.stubGlobal('fetch', fetchMock);
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<p>Painel carregado</p>} />
      </Routes>,
      { route: '/login' },
    );
    return fetchMock;
  }

  it('valida os campos antes de enviar', async () => {
    const fetchMock = setup(jsonResponse(200, {}));
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe seu e-mail.')).toBeInTheDocument();
    expect(screen.getByText('Informe sua senha.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/auth/login'))).toBe(false);
  });

  it('exibe a mensagem do servidor quando as credenciais são inválidas (sem alert do navegador)', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    setup(jsonResponse(401, { message: 'E-mail ou senha inválidos.', code: 'INVALID_CREDENTIALS' }));
    await userEvent.type(await screen.findByLabelText('E-mail'), 'admin@wisetech.demo');
    await userEvent.type(screen.getByLabelText('Senha'), 'errada');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('E-mail ou senha inválidos.')).toBeInTheDocument();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('entra e redireciona para o dashboard', async () => {
    setup(jsonResponse(200, { accessToken: 't', expiresIn: 900, user: adminUser }));
    await userEvent.type(await screen.findByLabelText('E-mail'), 'admin@wisetech.demo');
    await userEvent.type(screen.getByLabelText('Senha'), 'WiseTech@2026');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(screen.getByText('Painel carregado')).toBeInTheDocument());
  });

  it('mostra aviso específico para conta bloqueada', async () => {
    setup(jsonResponse(423, { message: 'Acesso temporariamente bloqueado.', code: 'ACCOUNT_LOCKED' }));
    await userEvent.type(await screen.findByLabelText('E-mail'), 'admin@wisetech.demo');
    await userEvent.type(screen.getByLabelText('Senha'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Acesso bloqueado temporariamente')).toBeInTheDocument();
  });
});
