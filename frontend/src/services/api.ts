import type { ApiErrorBody } from '@/types/api';

/**
 * Cliente HTTP do WiseTech Point.
 *  - O token de acesso fica apenas em memória (nunca em localStorage).
 *  - O refresh token trafega em cookie httpOnly gerenciado pelo navegador.
 *  - Ao receber 401 por token expirado, renova a sessão uma única vez (single-flight)
 *    e repete a requisição.
 */
export const API_BASE = '/api/v1';
/** Build de demonstração: API simulada no navegador com dados fictícios (sem servidor). */
export const DEMO = import.meta.env.VITE_DEMO === 'true';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Erros de validação por campo enviados pelo back-end. */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    if (Array.isArray(this.details)) {
      for (const d of this.details as { field?: string; messages?: string[] }[]) {
        if (d.field && d.messages?.length) out[d.field] = d.messages.join(', ');
      }
    }
    return out;
  }
}

let accessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let onSessionLost: (() => void) | null = null;
let onSessionRefreshed: ((body: unknown) => void) | null = null;

export const tokenStore = {
  get: () => accessToken,
  set: (t: string | null) => {
    accessToken = t;
  },
};

export function configureApi(handlers: { onSessionLost: () => void; onSessionRefreshed?: (body: unknown) => void }) {
  onSessionLost = handlers.onSessionLost;
  onSessionRefreshed = handlers.onSessionRefreshed ?? null;
}

async function parseError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> = {};
  try {
    body = await res.json();
  } catch {
    /* corpo vazio */
  }
  const fallback =
    res.status === 0 || res.status >= 500
      ? 'Não foi possível concluir a operação. Tente novamente em instantes.'
      : 'Não foi possível concluir a operação.';
  return new ApiError(res.status, body.message ?? fallback, body.code, body.details);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Renova a sessão usando o cookie httpOnly. Retorna o novo token ou null. */
export function refreshSession(): Promise<string | null> {
  if (DEMO) return import('@/demo/mockApi').then((d) => d.demoRequest('POST', '/auth/refresh')).then((b) => { accessToken = b.accessToken; onSessionRefreshed?.(b); return accessToken; }).catch(() => null);
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' });
        if (res.ok) {
          const body = await res.json();
          accessToken = body.accessToken;
          onSessionRefreshed?.(body);
          return accessToken;
        }
        const err = await parseError(res);
        if (err.code === 'REFRESH_RACE') {
          await sleep(250); // outra aba renovou ao mesmo tempo — o cookie novo já está disponível
          continue;
        }
        break;
      }
      accessToken = null;
      return null;
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Não tenta renovar a sessão em caso de 401 (rotas públicas de autenticação). */
  skipAuthRetry?: boolean;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const s = qs.toString();
  return `${API_BASE}${path}${s ? `?${s}` : ''}`;
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { body, query, skipAuthRetry, headers, ...init } = opts;
  if (DEMO) {
    const { demoRequest } = await import('@/demo/mockApi');
    try {
      return (await demoRequest(init.method ?? 'GET', path, query ?? {}, body)) as T;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && !skipAuthRetry) onSessionLost?.();
      throw e;
    }
  }
  const doFetch = () => {
    const h = new Headers(headers);
    if (body !== undefined) h.set('Content-Type', 'application/json');
    if (accessToken) h.set('Authorization', `Bearer ${accessToken}`);
    return fetch(buildUrl(path, query), {
      ...init,
      headers: h,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  let res: Response;
  try {
    res = await doFetch();
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Verifique sua rede e tente novamente.', 'NETWORK_ERROR');
  }

  if (res.status === 401 && !skipAuthRetry) {
    const token = await refreshSession();
    if (token) {
      res = await doFetch();
    } else {
      onSessionLost?.();
    }
  }

  if (!res.ok) {
    const err = await parseError(res);
    if (res.status === 401 && !skipAuthRetry) onSessionLost?.();
    throw err;
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, query?: RequestOptions['query']) => apiRequest<T>(path, { method: 'GET', query }),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => apiRequest<T>(path, { ...opts, method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
};

/** Envio multipart (arquivos). O token é anexado e a sessão é renovada se necessário. */
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  if (DEMO) return (await import('@/demo/mockApi')).demoRequest('POST', path, {}, form) as Promise<T>;
  const send = () => fetch(`${API_BASE}${path}`, { method: 'POST', body: form, credentials: 'include', headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
  let res = await send().catch(() => {
    throw new ApiError(0, 'Sem conexão com o servidor.', 'NETWORK_ERROR');
  });
  if (res.status === 401 && (await refreshSession())) res = await send();
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as T;
}

/** Download autenticado (relatórios, anexos): salva o arquivo pelo navegador. */
export async function apiDownload(path: string, query?: RequestOptions['query'], fallbackName = 'arquivo'): Promise<void> {
  if (DEMO) return (await import('@/demo/mockApi')).demoDownload(path, query ?? {});
  const url = buildUrl(path, query);
  const get = () => fetch(url, { credentials: 'include', headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
  let res = await get();
  if (res.status === 401 && (await refreshSession())) res = await get();
  if (!res.ok) throw await parseError(res);
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') ?? '';
  const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(cd)?.[1] ?? /filename="?([^";]+)"?/.exec(cd)?.[1] ?? fallbackName);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
