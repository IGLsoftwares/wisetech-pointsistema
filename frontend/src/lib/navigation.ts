import {
  BarChart3,
  CalendarCheck2,
  CalendarClock,
  ClipboardList,
  Clock3,
  FileUp,
  Fingerprint,
  Hourglass,
  LayoutDashboard,
  type LucideIcon,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** Permissão exigida (verificada também no back-end). */
  permission: string;
  /** Fase do plano em que o módulo é entregue. */
  phase: number;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.view', phase: 2, description: 'Visão geral da frequência do escritório' },
  { path: '/colaboradores', label: 'Colaboradores', icon: Users, permission: 'employees.read', phase: 2, description: 'Cadastro e perfil dos colaboradores' },
  { path: '/ponto', label: 'Controle de ponto', icon: Clock3, permission: 'attendance.read', phase: 3, description: 'Marcações diárias e mensais' },
  { path: '/frequencia', label: 'Frequência', icon: CalendarCheck2, permission: 'attendance.read', phase: 3, description: 'Apuração de frequência por período' },
  { path: '/ocorrencias', label: 'Faltas e atrasos', icon: ClipboardList, permission: 'absences.read', phase: 4, description: 'Ocorrências, justificativas e análise' },
  { path: '/banco-de-horas', label: 'Banco de horas', icon: Hourglass, permission: 'timebank.read', phase: 4, description: 'Saldos, créditos, débitos e extratos' },
  { path: '/jornadas', label: 'Jornadas de trabalho', icon: CalendarClock, permission: 'schedules.read', phase: 3, description: 'Jornadas, escalas, tolerâncias e vigências' },
  { path: '/relatorios', label: 'Relatórios', icon: BarChart3, permission: 'reports.generate', phase: 5, description: 'Espelho de ponto e relatórios em PDF, XLSX e CSV' },
  { path: '/equipamentos', label: 'Equipamentos', icon: Fingerprint, permission: 'devices.read', phase: 6, description: 'Terminais Hikvision e sincronização' },
  { path: '/importacoes', label: 'Importações', icon: FileUp, permission: 'imports.read', phase: 5, description: 'Importação de marcações (CSV, TXT, XLSX)' },
  { path: '/usuarios', label: 'Usuários', icon: UserCog, permission: 'users.read', phase: 1, description: 'Acesso de administradores e RH' },
  { path: '/auditoria', label: 'Auditoria', icon: ShieldCheck, permission: 'audit.read', phase: 1, description: 'Trilha de auditoria imutável' },
  { path: '/configuracoes', label: 'Configurações', icon: Settings, permission: 'settings.read', phase: 1, description: 'Empresa, fuso horário e segurança' },
];
