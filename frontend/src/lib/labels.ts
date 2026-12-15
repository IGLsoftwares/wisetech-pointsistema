/** Rótulos em português para códigos do back-end. */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  LOGIN: 'Login',
  LOGIN_FAILED: 'Falha de login',
  ACCOUNT_LOCKED: 'Conta bloqueada',
  LOGOUT: 'Logout',
  SESSION_REVOKED: 'Sessão encerrada',
  SESSION_REUSE_DETECTED: 'Reuso de sessão detectado',
  PASSWORD_RESET_REQUESTED: 'Recuperação de senha solicitada',
  PASSWORD_RESET: 'Senha redefinida',
  PASSWORD_CHANGED: 'Senha alterada',
  CREATE: 'Cadastro',
  UPDATE: 'Edição',
  DEACTIVATE: 'Desativação',
  REACTIVATE: 'Reativação',
  PERMISSION_CHANGE: 'Alteração de permissões',
  SETTINGS_CHANGE: 'Alteração de configurações',
  ATTENDANCE_ADJUSTMENT: 'Correção de ponto',
  JUSTIFICATION: 'Justificativa',
  APPROVE: 'Aprovação',
  REJECT: 'Rejeição',
  IMPORT: 'Importação',
  EXPORT: 'Exportação',
  SCHEDULE_CHANGE: 'Alteração de jornada',
};

export const ENTITY_LABELS: Record<string, string> = {
  session: 'Sessão',
  user: 'Usuário',
  company: 'Empresa',
  employee: 'Colaborador',
  schedule: 'Jornada',
  device: 'Equipamento',
  import: 'Importação',
};

export const LOGIN_REASON_LABELS: Record<string, string> = {
  INVALID_PASSWORD: 'Senha incorreta',
  USER_NOT_FOUND: 'Usuário inexistente',
  LOCKED: 'Conta bloqueada',
  USER_INACTIVE: 'Usuário inativo',
};

export const ROLE_LABELS: Record<string, string> = { ADMIN: 'Administrador', RH: 'Recursos Humanos' };

export const ATTENDANCE_STATUS: Record<string, { label: string; tone: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' }> = {
  NORMAL: { label: 'Normal', tone: 'success' },
  LATE: { label: 'Atrasado', tone: 'warning' },
  ABSENT: { label: 'Falta', tone: 'danger' },
  INCOMPLETE: { label: 'Incompleto', tone: 'warning' },
  EARLY_LEAVE: { label: 'Saída antecipada', tone: 'warning' },
  OVERTIME: { label: 'Hora extra', tone: 'primary' },
  PENDING_REVIEW: { label: 'Pendente de análise', tone: 'warning' },
  DAY_OFF: { label: 'Folga', tone: 'neutral' },
  HOLIDAY: { label: 'Feriado', tone: 'neutral' },
};
export const ORIGIN_LABELS: Record<string, string> = { DEVICE: 'Equipamento', IMPORT: 'Importação', MANUAL: 'Manual', DEMO: 'Demonstração' };
export const REVIEW_STATUS: Record<string, { label: string; tone: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' }> = {
  PENDING: { label: 'Pendente', tone: 'warning' },
  IN_REVIEW: { label: 'Em análise', tone: 'primary' },
  APPROVED: { label: 'Aprovada', tone: 'success' },
  REJECTED: { label: 'Rejeitada', tone: 'neutral' },
};
export const OCCURRENCE_TYPES: Record<string, string> = {
  ABSENCE: 'Falta (a classificar)',
  JUSTIFIED_ABSENCE: 'Falta justificada',
  UNJUSTIFIED_ABSENCE: 'Falta injustificada',
  LATE: 'Atraso',
  EARLY_LEAVE: 'Saída antecipada',
  PARTIAL_ABSENCE: 'Ausência parcial',
  MEDICAL_CERTIFICATE: 'Atestado',
  AUTHORIZED_DAY_OFF: 'Folga autorizada',
  INCOMPLETE_RECORD: 'Registro incompleto',
  OTHER: 'Outras ocorrências',
};
export const EMPLOYEE_STATUS: Record<string, { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  ACTIVE: { label: 'Ativo', tone: 'success' },
  ON_LEAVE: { label: 'Afastado', tone: 'warning' },
  INACTIVE: { label: 'Inativo', tone: 'neutral' },
};
export const SCHEDULE_TYPES: Record<string, string> = { FIXED: 'Fixa (dias da semana)', ROTATION: 'Escala cíclica', FLEXIBLE: 'Flexível (carga diária)' };
export const OVERTIME_POLICY: Record<string, string> = { MANUAL: 'Análise caso a caso', PAYROLL: 'Pagamento (após aprovação)', TIME_BANK: 'Banco de horas (após aprovação)', NONE: 'Não gera hora extra' };
export const DEVICE_STATUS: Record<string, { label: string; tone: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' }> = {
  NOT_CONFIGURED: { label: 'Não configurado', tone: 'neutral' },
  UNKNOWN: { label: 'Não verificado', tone: 'neutral' },
  ONLINE: { label: 'Online', tone: 'success' },
  OFFLINE: { label: 'Offline', tone: 'danger' },
  ERROR: { label: 'Erro', tone: 'danger' },
};
export const CONNECTORS: Record<string, string> = {
  ISAPI: 'Hikvision ISAPI (consulta direta na rede)',
  PUSH_SDK: 'Push HTTP (o equipamento envia os eventos)',
  HIKCENTRAL_OPENAPI: 'HikCentral OpenAPI (pendente)',
  MANUAL_IMPORT: 'Importação manual de arquivos',
  DEMO: 'Demonstração (eventos simulados)',
};
export const TX_TYPES: Record<string, string> = { CREDIT: 'Crédito', DEBIT: 'Débito', COMPENSATION: 'Compensação', ADJUSTMENT: 'Ajuste', EXPIRATION: 'Expiração', REVERSAL: 'Estorno' };
Object.assign(AUDIT_ACTION_LABELS, { DOCUMENT_ACCESS: 'Acesso a documento', DEVICE_TEST: 'Teste de equipamento', DEVICE_SYNC: 'Sincronização', DEVICE_REPROCESS: 'Reprocessamento' });
Object.assign(ENTITY_LABELS, { attendance: 'Ponto', attendance_adjustment: 'Correção de ponto', occurrence: 'Ocorrência', justification: 'Justificativa', overtime: 'Hora extra', time_bank: 'Banco de horas', report: 'Relatório', labor_rules: 'Regras da jornada', department: 'Departamento', position: 'Cargo' });
