import { screen } from '@testing-library/react';
import { adminUser, jsonResponse, renderWithProviders, rhUser } from '@/test/utils';
import { Sidebar } from './Sidebar';

function setupAs(user: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => jsonResponse(200, { accessToken: 't', user })),
  );
  renderWithProviders(<Sidebar collapsed={false} onToggleCollapsed={() => {}} mobileOpen={false} onCloseMobile={() => {}} />, { route: '/usuarios' });
}

describe('Sidebar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('administrador vê Usuários e Auditoria, com a página atual destacada', async () => {
    setupAs(adminUser);
    const users = await screen.findByRole('link', { name: 'Usuários' });
    expect(users).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Auditoria' })).toBeInTheDocument();
  });

  it('RH não vê itens sem permissão', async () => {
    setupAs(rhUser);
    expect(await screen.findByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuários' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Auditoria' })).not.toBeInTheDocument();
  });
});
