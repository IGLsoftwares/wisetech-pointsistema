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
