import { z } from 'zod';
import { strongPassword } from './auth.schemas';

export const createUserSchema = z.object({
  name: z.string().trim().min(3, 'Informe o nome completo.').max(160),
  email: z.string().trim().min(1, 'Informe o e-mail.').email('Informe um e-mail válido.').max(200),
  roleCode: z.enum(['ADMIN', 'RH'], { message: 'Selecione o perfil.' }),
  password: strongPassword,
});
export type CreateUserForm = z.infer<typeof createUserSchema>;

export const editUserSchema = z.object({
  name: z.string().trim().min(3, 'Informe o nome completo.').max(160),
  roleCode: z.enum(['ADMIN', 'RH']),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  justification: z.string().max(500).optional(),
});
export type EditUserForm = z.infer<typeof editUserSchema>;

export const resetUserPasswordSchema = z.object({ password: strongPassword });
export type ResetUserPasswordForm = z.infer<typeof resetUserPasswordSchema>;
