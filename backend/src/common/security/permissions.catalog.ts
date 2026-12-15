/**
 * Catálogo de permissões do WiseTech Point.
 * A verificação é feita no back-end (PermissionsGuard); o front-end apenas
 * oculta o que o usuário não pode usar.
 */
export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard.view',
  EMPLOYEES_READ: 'employees.read',
  EMPLOYEES_WRITE: 'employees.write',
  ATTENDANCE_READ: 'attendance.read',
  ATTENDANCE_ADJUST: 'attendance.adjust',
  SCHEDULES_READ: 'schedules.read',
  SCHEDULES_WRITE: 'schedules.write',
  ABSENCES_READ: 'absences.read',
  ABSENCES_WRITE: 'absences.write',
  ABSENCES_REVIEW: 'absences.review',
  DOCUMENTS_READ: 'documents.read',
  TIMEBANK_READ: 'timebank.read',
  TIMEBANK_WRITE: 'timebank.write',
  REPORTS_GENERATE: 'reports.generate',
  DEVICES_READ: 'devices.read',
  DEVICES_MANAGE: 'devices.manage',
  IMPORTS_READ: 'imports.read',
  IMPORTS_EXECUTE: 'imports.execute',
  USERS_READ: 'users.read',
  USERS_MANAGE: 'users.manage',
  AUDIT_READ: 'audit.read',
  SETTINGS_READ: 'settings.read',
  SETTINGS_MANAGE: 'settings.manage',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_DESCRIPTIONS: Record<PermissionCode, { module: string; description: string }> = {
  'dashboard.view': { module: 'dashboard', description: 'Visualizar o dashboard' },
  'employees.read': { module: 'employees', description: 'Consultar colaboradores' },
  'employees.write': { module: 'employees', description: 'Cadastrar, editar e desativar colaboradores' },
  'attendance.read': { module: 'attendance', description: 'Consultar marcações e frequência' },
  'attendance.adjust': { module: 'attendance', description: 'Registrar correções de ponto' },
  'schedules.read': { module: 'schedules', description: 'Consultar jornadas' },
  'schedules.write': { module: 'schedules', description: 'Criar e alterar jornadas' },
  'absences.read': { module: 'absences', description: 'Consultar ocorrências' },
  'absences.write': { module: 'absences', description: 'Registrar ocorrências e justificativas' },
  'absences.review': { module: 'absences', description: 'Analisar, aprovar e rejeitar ocorrências' },
  'documents.read': { module: 'absences', description: 'Acessar documentos anexados' },
  'timebank.read': { module: 'time-bank', description: 'Consultar banco de horas' },
  'timebank.write': { module: 'time-bank', description: 'Lançar movimentações no banco de horas' },
  'reports.generate': { module: 'reports', description: 'Gerar e exportar relatórios' },
  'devices.read': { module: 'devices', description: 'Consultar equipamentos' },
  'devices.manage': { module: 'devices', description: 'Cadastrar e configurar equipamentos' },
  'imports.read': { module: 'imports', description: 'Consultar importações' },
  'imports.execute': { module: 'imports', description: 'Executar importações' },
  'users.read': { module: 'users', description: 'Consultar usuários do sistema' },
  'users.manage': { module: 'users', description: 'Gerenciar usuários e permissões' },
  'audit.read': { module: 'audit', description: 'Consultar a trilha de auditoria' },
  'settings.read': { module: 'settings', description: 'Consultar configurações' },
  'settings.manage': { module: 'settings', description: 'Alterar configurações do sistema' },
};

export const ALL_PERMISSIONS = Object.values(PERMISSIONS) as PermissionCode[];

/** Perfis padrão. ADMIN: acesso completo. RH: acesso operacional. */
export const DEFAULT_ROLES: Record<'ADMIN' | 'RH', { name: string; description: string; permissions: PermissionCode[] }> = {
  ADMIN: {
    name: 'Administrador',
    description: 'Acesso completo ao sistema',
    permissions: ALL_PERMISSIONS,
  },
  RH: {
    name: 'Recursos Humanos',
    description: 'Acesso operacional: colaboradores, ponto, ocorrências, banco de horas, relatórios e importações',
    permissions: ALL_PERMISSIONS.filter(
      (p) => !['users.read', 'users.manage', 'devices.manage', 'settings.manage', 'audit.read'].includes(p),
    ),
  },
};
