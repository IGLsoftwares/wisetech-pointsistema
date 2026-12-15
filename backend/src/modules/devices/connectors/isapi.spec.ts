import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { IsapiConnector } from './isapi';
import { minimizePayload } from './types';

const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const USER = 'admin';
const PASS = 'Senha#Equip1';
const REALM = 'DS-K1T341';
const NONCE = 'abc123nonce';

/** Equipamento Hikvision simulado: exige Digest e responde ISAPI com paginação. */
function fakeDevice(): Promise<{ server: Server; port: number; requests: string[] }> {
  const requests: string[] = [];
  const events = Array.from({ length: 45 }, (_, i) => ({
    major: 5,
    minor: i % 9 === 0 ? 0x09 : 0x4b, // alguns eventos não são marcação (ex.: cartão inexistente)
    time: `2026-12-15T08:${String(i).padStart(2, '0')}:00-04:00`,
    employeeNoString: i % 9 === 0 ? undefined : String(1001 + (i % 5)),
    serialNo: 500 + i,
    pictureURL: 'http://x/foto.jpg',
    name: 'Fulano',
  }));
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      requests.push(`${req.method} ${req.url}`);
      const auth = req.headers.authorization ?? '';
      const f = Object.fromEntries([...auth.matchAll(/(\w+)="?([^",]+)"?/g)].map((m) => [m[1], m[2]]));
      const ha1 = md5(`${USER}:${REALM}:${PASS}`);
      const expected = md5(`${ha1}:${NONCE}:${f.nc}:${f.cnonce}:auth:${md5(`${req.method}:${f.uri}`)}`);
      if (!auth.startsWith('Digest') || f.response !== expected) {
        res.writeHead(401, { 'WWW-Authenticate': `Digest realm="${REALM}", qop="auth", nonce="${NONCE}", opaque="op"` });
        return res.end();
      }
      if (req.url?.startsWith('/ISAPI/System/deviceInfo')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ DeviceInfo: { deviceName: 'Recepção', model: 'DS-K1T341AMF', serialNumber: 'SN123', firmwareVersion: 'V3.2' } }));
      }
      if (req.url?.startsWith('/ISAPI/AccessControl/AcsEvent')) {
        const cond = JSON.parse(body).AcsEventCond;
        const page = events.slice(cond.searchResultPosition, cond.searchResultPosition + cond.maxResults);
        const more = cond.searchResultPosition + page.length < events.length;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ AcsEvent: { searchID: cond.searchID, responseStatusStrg: more ? 'MORE' : 'OK', numOfMatches: page.length, totalMatches: events.length, InfoList: page } }));
      }
      res.writeHead(404).end();
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: (server.address() as AddressInfo).port, requests })));
}

describe('conector ISAPI (equipamento simulado)', () => {
  let dev: Awaited<ReturnType<typeof fakeDevice>>;
  const cfg = () => ({ id: 'd1', host: '127.0.0.1', port: dev.port, useHttps: false, username: USER, password: PASS, timezone: 'America/Manaus', isDemo: false });
  beforeAll(async () => (dev = await fakeDevice()));
  afterAll(() => dev.server.close());

  it('autentica com Digest e identifica o modelo', async () => {
    const r = await new IsapiConnector().testConnection(cfg());
    expect(r.ok).toBe(true);
    expect(r.info).toMatchObject({ model: 'DS-K1T341AMF', serialNumber: 'SN123' });
  });

  it('senha errada não é tratada como conectado', async () => {
    const r = await new IsapiConnector().testConnection({ ...cfg(), password: 'errada' });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/recusados/);
  });

  it('equipamento inacessível retorna falha clara', async () => {
    const r = await new IsapiConnector().testConnection({ ...cfg(), port: 1 });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Sem comunicação/);
  });

  it('busca paginada, filtra eventos que não são marcação e minimiza dados', async () => {
    const r = await new IsapiConnector().fetchEvents(cfg(), null, new Date('2026-12-15T13:00:00Z'));
    expect(r.events).toHaveLength(40); // 45 - 5 sem marcação
    expect(new Set(r.events.map((e) => e.externalEventId)).size).toBe(40);
    expect(r.events[0].payload).not.toHaveProperty('pictureURL');
    expect(r.nextCursor).toBe('2026-12-15T12:44:00.000Z');
    expect(dev.requests.filter((x) => x.includes('AcsEvent')).length).toBeGreaterThanOrEqual(2);
  });

  it('minimização remove imagens e campos binários em qualquer nível', () => {
    expect(minimizePayload({ a: 1, faceData: 'x', nested: { picUrl: 'y', ok: true } })).toEqual({ a: 1, nested: { ok: true } });
  });
});
