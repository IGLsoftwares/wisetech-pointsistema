import { z } from 'zod';

/**
 * Validação de formulários no cliente (experiência do usuário).
 * O back-end valida novamente e é a fonte oficial das regras.
 */
export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Informe seu e-mail.').email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.'),
});
export type LoginForm = z.infer<typeof loginSchema>;

export const forgotSchema = z.object({
  email: z.string().trim().min(1, 'Informe seu e-mail.').email('Informe um e-mail válido.'),
});
export type ForgotForm = z.infer<typeof forgotSchema>;

export const PASSWORD_RULES: { id: string; label: string; test: (v: string) => boolean }[] = [
  { id: 'len', label: 'Ao menos 10 caracteres', test: (v) => v.length >= 10 },
  { id: 'lower', label: 'Uma letra minúscula', test: (v) => /[a-z]/.test(v) },
  { id: 'upper', label: 'Uma letra maiúscula', test: (v) => /[A-Z]/.test(v) },
  { id: 'digit', label: 'Um número', test: (v) => /[0-9]/.test(v) },
  { id: 'symbol', label: 'Um símbolo', test: (v) => /[^A-Za-z0-9]/.test(v) },
];

export const strongPassword = z
  .string()
  .max(128, 'A senha deve ter no máximo 128 caracteres.')
  .refine((v) => PASSWORD_RULES.every((r) => r.test(v)), 'A senha não atende aos requisitos de segurança.');

export const resetSchema = z
  .object({ password: strongPassword, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'As senhas não conferem.' });
export type ResetForm = z.infer<typeof resetSchema>;

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'Informe a senha atual.'), newPassword: strongPassword, confirm: z.string() })
  .refine((d) => d.newPassword === d.confirm, { path: ['confirm'], message: 'As senhas não conferem.' })
  .refine((d) => d.newPassword !== d.currentPassword, { path: ['newPassword'], message: 'A nova senha deve ser diferente da atual.' });
export type ChangePasswordForm = z.infer<typeof changePasswordSchema>;
