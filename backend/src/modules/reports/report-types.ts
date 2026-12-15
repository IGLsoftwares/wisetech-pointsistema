export type Align = 'left' | 'right' | 'center';
export type Format = 'text' | 'minutes' | 'signedMinutes' | 'date' | 'datetime' | 'number';

export interface Column {
  key: string;
  label: string;
  align?: Align;
  format?: Format;
  width?: number; // proporção relativa no PDF
}

export interface ReportSection {
  title?: string; // ex.: colaborador no espelho de ponto
  subtitle?: string;
  rows: Record<string, unknown>[];
  totals?: Record<string, unknown>;
  signature?: boolean;
}

export interface ReportData {
  type: string;
  title: string;
  description: string;
  columns: Column[];
  sections: ReportSection[];
  meta: {
    company: string;
    generatedAt: string;
    generatedBy: string;
    timezone: string;
    filters: { label: string; value: string }[];
    notes: string[];
  };
}

export const REPORT_CATALOG = [
  { type: 'espelho', title: 'Espelho de ponto', description: 'Marcações e apuração diária por colaborador, com assinaturas.' },
  { type: 'frequencia-mensal', title: 'Frequência mensal', description: 'Resumo de frequência de todos os colaboradores no período.' },
  { type: 'frequencia-individual', title: 'Frequência individual', description: 'Dia a dia de um colaborador no período.' },
  { type: 'faltas', title: 'Faltas', description: 'Dias sem marcação em dia de trabalho previsto e sua situação de análise.' },
  { type: 'atrasos', title: 'Atrasos', description: 'Entradas após o horário previsto (além da tolerância).' },
  { type: 'saidas-antecipadas', title: 'Saídas antecipadas', description: 'Saídas antes do horário previsto (além da tolerância).' },
  { type: 'horas-extras', title: 'Horas extras', description: 'Horas extras apuradas, análise e destinação.' },
  { type: 'banco-de-horas', title: 'Banco de horas', description: 'Saldos e movimentações do banco de horas.' },
  { type: 'ocorrencias', title: 'Ocorrências', description: 'Ocorrências, justificativas e decisões.' },
  { type: 'geral', title: 'Relatório geral', description: 'Consolidado por colaborador: horas, faltas, atrasos, extras e saldos.' },
  { type: 'comprovantes', title: 'Comprovantes de marcação', description: 'Lista de cada marcação registrada (data, hora, origem) para entrega ao trabalhador.' },
] as const;

export type ReportType = (typeof REPORT_CATALOG)[number]['type'];
