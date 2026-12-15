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

export const PLANNED_FEATURES: Record<string, string[]> = {
  '/dashboard': [
    'Indicadores: colaboradores, presentes, ausentes, atrasados, em intervalo, sem entrada',
    'Horas trabalhadas, horas extras, banco de horas e ocorrências pendentes',
    'Gráficos de frequência diária, semanal e mensal, atrasos, faltas e horas extras',
    'Atividades recentes e status do equipamento, com filtros por período e departamento',
  ],
  '/colaboradores': [
    'Cadastro completo (CPF, matrícula, cargo, departamento, jornada, ID Hikvision)',
    'Pesquisa, filtros, desativação sem perda de histórico e perfil individual',
    'Departamentos personalizados',
  ],
  '/ponto': [
    'Tabela de marcações com entrada, intervalo, saída, total, previsto, saldo e situação',
    'Visualização diária e mensal, detalhes do dia e origem do registro',
    'Correções administrativas separadas, com justificativa e rastreabilidade',
  ],
  '/frequencia': ['Apuração por colaborador e período', 'Motor de cálculo em minutos (virada de dia, noturno, feriados, folgas)'],
  '/ocorrencias': [
    'Faltas, atrasos, saídas antecipadas, atestados e folgas',
    'Justificativas com anexos protegidos, análise, aprovação e rejeição',
  ],
  '/banco-de-horas': ['Saldo, créditos, débitos e compensações', 'Extrato individual rastreável, conforme instrumento aplicável'],
  '/jornadas': ['Jornadas fixas, escalas e flexíveis', 'Tolerâncias, intervalos, noturno e histórico com data de vigência'],
  '/relatorios': ['Espelho de ponto e 10 relatórios obrigatórios', 'Exportação PDF, XLSX e CSV com pré-visualização'],
  '/equipamentos': [
    'Cadastro e teste de conexão (ISAPI, Push SDK, HikCentral OpenAPI)',
    'Sincronização incremental, idempotente, com controle de falhas',
    'Credenciais criptografadas no servidor',
  ],
  '/importacoes': ['Fluxo guiado: leitura, mapeamento, validação, duplicidades e confirmação', 'Histórico com totais processados'],
};
