import { createHash, randomBytes } from 'node:crypto';

const md5 = (s: string) => createHash('md5').update(s).digest('hex');

function parseChallenge(header: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of header.replace(/^Digest\s+/i, '').matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g)) out[m[1].toLowerCase()] = m[2] ?? m[3];
  return out;
}

/** Requisição HTTP com autenticação Digest (RFC 7616, MD5) — padrão dos equipamentos Hikvision (ISAPI). */
export async function digestFetch(url: string, init: { method: string; body?: string; headers?: Record<string, string>; timeoutMs?: number }, user: string, pass: string): Promise<Response> {
  const timeout = init.timeoutMs ?? 10_000;
  const req = (auth?: string) =>
    fetch(url, { method: init.method, body: init.body, headers: { ...(init.headers ?? {}), ...(auth ? { Authorization: auth } : {}) }, signal: AbortSignal.timeout(timeout) });
  const first = await req();
  if (first.status !== 401) return first;
  const www = first.headers.get('www-authenticate') ?? '';
  await first.arrayBuffer().catch(() => undefined);
  if (!/^Digest/i.test(www)) {
    if (/^Basic/i.test(www)) return req(`Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`);
    return first;
  }
  const c = parseChallenge(www);
  const uri = new URL(url).pathname + new URL(url).search;
  const nc = '00000001';
  const cnonce = randomBytes(8).toString('hex');
  const qop = c.qop?.split(',').map((x) => x.trim()).includes('auth') ? 'auth' : undefined;
  const ha1 = md5(`${user}:${c.realm}:${pass}`);
  const ha2 = md5(`${init.method}:${uri}`);
  const response = qop ? md5(`${ha1}:${c.nonce}:${nc}:${cnonce}:${qop}:${ha2}`) : md5(`${ha1}:${c.nonce}:${ha2}`);
  const parts = [`username="${user}"`, `realm="${c.realm}"`, `nonce="${c.nonce}"`, `uri="${uri}"`, `response="${response}"`, 'algorithm=MD5'];
  if (qop) parts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  if (c.opaque) parts.push(`opaque="${c.opaque}"`);
  return req(`Digest ${parts.join(', ')}`);
}
