import { z } from 'zod';

export const companySchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da empresa.').max(160),
  legalName: z.string().trim().max(200).optional(),
  cnpj: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v === '' || v.length === 14, 'O CNPJ deve ter 14 dígitos.'),
  timezone: z.string().min(1, 'Selecione o fuso horário.'),
  justification: z.string().max(500).optional(),
});
export type CompanyFormInput = z.input<typeof companySchema>;
export type CompanyForm = z.output<typeof companySchema>;
