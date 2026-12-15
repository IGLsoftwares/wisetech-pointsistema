import { ConnectorNotSupportedError, type ConnectionResult, type DeviceConfig, type DeviceConnector, type FetchResult } from './types';

/** Importação manual: o equipamento não é consultado; marcações chegam por arquivo. */
export class ManualImportConnector implements DeviceConnector {
  readonly label = 'Importação manual de arquivos';
  readonly pull = false;
  async testConnection(): Promise<ConnectionResult> {
    return { ok: false, message: 'Este equipamento não tem conexão direta. Envie os registros em Importações.' };
  }
  async fetchEvents(): Promise<FetchResult> {
    throw new ConnectorNotSupportedError('Sincronização indisponível: use Importações para enviar o arquivo exportado do equipamento.');
  }
}

/**
 * Recebimento por push HTTP (ISAPI "HTTP Listening"): o equipamento envia cada evento ao
 * endereço do WiseTech Point. Não há consulta ativa; o "teste" informa a configuração necessária.
 * Observação: o Hikvision Push/ISUP SDK nativo exige bibliotecas proprietárias e não é suportado
 * diretamente nesta versão — o push HTTP é a alternativa implementada.
 */
export class PushHttpConnector implements DeviceConnector {
  readonly label = 'Push HTTP (o equipamento envia os eventos)';
  readonly pull = false;
  async testConnection(): Promise<ConnectionResult> {
    return { ok: false, message: 'Modo push: configure no equipamento o endereço de recebimento exibido nesta tela. O status muda para "Online" quando o primeiro evento chegar.' };
  }
  async fetchEvents(): Promise<FetchResult> {
    throw new ConnectorNotSupportedError('Modo push: os eventos são recebidos automaticamente quando o equipamento os envia.');
  }
}

/** HikCentral OpenAPI: estrutura preparada; implementação depende de AK/SK e versão do HikCentral do cliente. */
export class HikCentralConnector implements DeviceConnector {
  readonly label = 'HikCentral Professional OpenAPI';
  readonly pull = true;
  async testConnection(): Promise<ConnectionResult> {
    return { ok: false, message: 'Conector HikCentral ainda não implementado: aguarda confirmação de que o cliente usa HikCentral, sua versão e as credenciais de API (AK/SK). Ver docs/PENDENCIAS.md.' };
  }
  async fetchEvents(): Promise<FetchResult> {
    throw new ConnectorNotSupportedError('Conector HikCentral ainda não implementado (pendência documentada).');
  }
}

/** Adaptador DEMONSTRATIVO: gera eventos simulados. Nunca representa um equipamento real. */
export class DemoConnector implements DeviceConnector {
  readonly label = 'Demonstração (eventos simulados)';
  readonly pull = true;
  constructor(private readonly employeeNos: () => Promise<string[]>) {}
  async testConnection(cfg: DeviceConfig): Promise<ConnectionResult> {
    return { ok: true, message: 'Adaptador de DEMONSTRAÇÃO: nenhuma conexão real é feita.', info: { model: 'Simulador WiseTech (demo)', deviceId: cfg.id } };
  }
  async fetchEvents(cfg: DeviceConfig, cursor: string | null, until: Date): Promise<FetchResult> {
    const nos = await this.employeeNos();
    const since = cursor ? new Date(cursor) : new Date(until.getTime() - 3_600_000);
    const events = nos.slice(0, 3).map((no, i) => {
      const time = new Date(Math.max(since.getTime() + (i + 1) * 60_000, until.getTime() - (3 - i) * 60_000));
      return { externalEventId: `demo-${no}-${Math.floor(time.getTime() / 60_000)}`, employeeNo: no, time, payload: { demo: true, employeeNoString: no, time: time.toISOString() } };
    }).filter((e) => e.time <= until);
    return { events, nextCursor: until.toISOString() };
  }
}
