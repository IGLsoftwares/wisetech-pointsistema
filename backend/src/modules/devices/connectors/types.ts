/** Interface comum da Device Integration Layer. */
export interface DeviceConfig {
  id: string;
  host: string | null;
  port: number | null;
  useHttps: boolean;
  username: string | null;
  password: string | null; // já descriptografada, somente em memória no servidor
  timezone: string;
  isDemo: boolean;
}

export interface RawDeviceEvent {
  externalEventId: string | null; // serialNo / NSR — base da deduplicação
  employeeNo: string | null;
  time: Date;
  payload: Record<string, unknown>; // minimizado (sem imagens/biometria)
}

export interface ConnectionResult {
  ok: boolean;
  message: string;
  info?: Record<string, string>;
}

export interface FetchResult {
  events: RawDeviceEvent[];
  nextCursor: string | null;
  partial?: string;
}

export class ConnectorNotSupportedError extends Error {}

export interface DeviceConnector {
  readonly label: string;
  readonly pull: boolean; // true = o servidor busca os eventos; false = recebe (push) ou importação
  testConnection(cfg: DeviceConfig): Promise<ConnectionResult>;
  fetchEvents(cfg: DeviceConfig, cursor: string | null, until: Date): Promise<FetchResult>;
}

/** Campos que nunca são armazenados (imagens, templates biométricos, dados binários). */
const DROP = /picture|pic|image|face|finger|template|binary|base64|photo|data$/i;
export function minimizePayload(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(obj)
      .filter(([k, v]) => !DROP.test(k) && !(typeof v === 'string' && v.length > 500))
      .map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) ? minimizePayload(v as Record<string, unknown>) : v]),
  );
}
