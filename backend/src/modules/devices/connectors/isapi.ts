import { randomUUID } from 'node:crypto';
import { offsetMinutes } from '../../../common/time/tz';
import { digestFetch } from './digest';
import { minimizePayload, type ConnectionResult, type DeviceConfig, type DeviceConnector, type FetchResult, type RawDeviceEvent } from './types';

/**
 * Códigos "minor" de eventos de controle de acesso (major 5) considerados marcação.
 * 0x01 cartão válido, 0x26 digital aprovada, 0x4B face aprovada.
 * ATENÇÃO: confirmar com o modelo/firmware do equipamento (ver docs/PENDENCIAS.md).
 */
export const ISAPI_PUNCH_MINORS = [0x01, 0x26, 0x4b];
const PAGE = 30;

function isoWithOffset(d: Date, tz: string): string {
  const off = offsetMinutes(d, tz);
  const local = new Date(d.getTime() + off * 60_000).toISOString().slice(0, 19);
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${local}${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

export class IsapiConnector implements DeviceConnector {
  readonly label = 'Hikvision ISAPI (consulta direta)';
  readonly pull = true;

  private base(cfg: DeviceConfig) {
    if (!cfg.host) throw new Error('Informe o IP/host do equipamento.');
    return `${cfg.useHttps ? 'https' : 'http'}://${cfg.host}:${cfg.port ?? (cfg.useHttps ? 443 : 80)}`;
  }

  private creds(cfg: DeviceConfig) {
    if (!cfg.username || !cfg.password) throw new Error('Configure usuário e senha do equipamento.');
    return [cfg.username, cfg.password] as const;
  }

  async testConnection(cfg: DeviceConfig): Promise<ConnectionResult> {
    try {
      const [u, p] = this.creds(cfg);
      const res = await digestFetch(`${this.base(cfg)}/ISAPI/System/deviceInfo?format=json`, { method: 'GET' }, u, p);
      if (res.status === 401) return { ok: false, message: 'Usuário ou senha do equipamento recusados (401).' };
      if (!res.ok) return { ok: false, message: `O equipamento respondeu HTTP ${res.status}.` };
      const text = await res.text();
      const pick = (k: string) => (text.match(new RegExp(`"${k}"\\s*:\\s*"([^"]*)"`)) ?? text.match(new RegExp(`<${k}>([^<]*)</${k}>`)))?.[1];
      const info = Object.fromEntries(
        (['deviceName', 'model', 'serialNumber', 'firmwareVersion', 'macAddress'] as const).map((k) => [k, pick(k) ?? '']).filter(([, v]) => v),
      );
      return { ok: true, message: `Conectado${info.model ? ` — modelo ${info.model}` : ''}.`, info };
    } catch (e) {
      const err = e as Error & { cause?: { code?: string } };
      const code = err.cause?.code;
      const msg = code === 'ECONNREFUSED' ? 'conexão recusada' : code === 'ENOTFOUND' ? 'host não encontrado' : err.name === 'TimeoutError' ? 'tempo esgotado' : err.message;
      return { ok: false, message: `Sem comunicação com o equipamento: ${msg}.` };
    }
  }

  /** Busca incremental paginada de eventos de acesso desde o cursor (com sobreposição de 5 min). */
  async fetchEvents(cfg: DeviceConfig, cursor: string | null, until: Date): Promise<FetchResult> {
    const [u, p] = this.creds(cfg);
    const start = cursor ? new Date(new Date(cursor).getTime() - 5 * 60_000) : new Date(until.getTime() - 7 * 86_400_000);
    const searchID = randomUUID();
    const events: RawDeviceEvent[] = [];
    let position = 0;
    let latest = cursor ? new Date(cursor) : start;
    for (let guard = 0; guard < 500; guard++) {
      const body = JSON.stringify({
        AcsEventCond: { searchID, searchResultPosition: position, maxResults: PAGE, major: 5, minor: 0, startTime: isoWithOffset(start, cfg.timezone), endTime: isoWithOffset(until, cfg.timezone) },
      });
      const res = await digestFetch(`${this.base(cfg)}/ISAPI/AccessControl/AcsEvent?format=json`, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, timeoutMs: 20_000 }, u, p);
      if (!res.ok) throw new Error(`Consulta de eventos falhou: HTTP ${res.status}.`);
      const json = (await res.json()) as { AcsEvent?: { responseStatusStrg?: string; numOfMatches?: number; InfoList?: Record<string, unknown>[] } };
      const list = json.AcsEvent?.InfoList ?? [];
      for (const ev of list) {
        const minor = Number(ev.minor);
        const employeeNo = (ev.employeeNoString ?? ev.employeeNo ?? null) as string | null;
        if (!ISAPI_PUNCH_MINORS.includes(minor) || !employeeNo || !ev.time) continue;
        const time = new Date(String(ev.time));
        if (Number.isNaN(time.getTime())) continue;
        if (time > latest) latest = time;
        events.push({ externalEventId: ev.serialNo !== undefined ? String(ev.serialNo) : null, employeeNo: String(employeeNo), time, payload: minimizePayload(ev) });
      }
      position += list.length;
      if (json.AcsEvent?.responseStatusStrg !== 'MORE' || list.length === 0) break;
    }
    return { events, nextCursor: latest.toISOString() };
  }
}
