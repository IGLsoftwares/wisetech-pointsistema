import { ApiError, apiRequest, configureApi, tokenStore } from './api';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('cliente da API', () => {
  const lost = vi.fn();
  beforeEach(() => {
    tokenStore.set('token-antigo');
    lost.mockReset();
    configureApi({ onSessionLost: lost });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('envia o token de acesso no cabeçalho Authorization', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    await apiRequest('/x');
    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer token-antigo');
  });

  it('renova a sessão uma única vez em requisições simultâneas e repete as requisições', async () => {
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) return json(200, { accessToken: 'token-novo', user: {} });
      const auth = (init.headers as Headers).get('Authorization');
      return auth === 'Bearer token-novo' ? json(200, { ok: true }) : json(401, { message: 'expirado', code: 'TOKEN_INVALID' });
    });
    vi.stubGlobal('fetch', fetchMock);
    const results = await Promise.all([apiRequest('/a'), apiRequest('/b'), apiRequest('/c')]);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/auth/refresh'))).toHaveLength(1);
    expect(tokenStore.get()).toBe('token-novo');
  });

  it('tenta novamente quando a renovação concorre com outra aba', async () => {
    let refreshCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/auth/refresh')) {
          refreshCalls++;
          return refreshCalls === 1 ? json(401, { message: 'corrida', code: 'REFRESH_RACE' }) : json(200, { accessToken: 'ok' });
        }
        return tokenStore.get() === 'ok' ? json(200, {}) : json(401, {});
      }),
    );
    await apiRequest('/x');
    expect(refreshCalls).toBe(2);
  });

  it('notifica perda de sessão quando a renovação falha', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url.endsWith('/auth/refresh') ? json(401, { code: 'SESSION_INVALID' }) : json(401, { message: 'x' }))),
    );
    await expect(apiRequest('/x')).rejects.toBeInstanceOf(ApiError);
    expect(lost).toHaveBeenCalled();
    expect(tokenStore.get()).toBeNull();
  });

  it('expõe mensagem, código e erros por campo do back-end', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        json(400, { message: 'Dados inválidos', code: 'VALIDATION_ERROR', details: [{ field: 'email', messages: ['deve ser um e-mail válido'] }] }),
      ),
    );
    const err = (await apiRequest('/x').catch((e) => e)) as ApiError;
    expect(err.status).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.fieldErrors).toEqual({ email: 'deve ser um e-mail válido' });
  });

  it('converte falha de rede em mensagem amigável', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(apiRequest('/x')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
