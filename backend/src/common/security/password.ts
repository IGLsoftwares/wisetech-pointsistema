import * as argon2 from 'argon2';

/** Parâmetros Argon2id (OWASP: m=19 MiB, t=2, p=1 como mínimo). */
export const ARGON2_OPTIONS: argon2.HashOptions = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export const PASSWORD_MIN_LENGTH = 10;

export interface PasswordPolicyResult {
  valid: boolean;
  errors: string[];
}

/** Política de senha: mínimo de 10 caracteres, com maiúscula, minúscula, número e símbolo. */
export function checkPasswordPolicy(password: string, context: { email?: string; name?: string } = {}): PasswordPolicyResult {
  const errors: string[] = [];
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH)
    errors.push(`A senha deve ter ao menos ${PASSWORD_MIN_LENGTH} caracteres.`);
  if (password && password.length > 128) errors.push('A senha deve ter no máximo 128 caracteres.');
  if (!/[a-z]/.test(password ?? '')) errors.push('Inclua ao menos uma letra minúscula.');
  if (!/[A-Z]/.test(password ?? '')) errors.push('Inclua ao menos uma letra maiúscula.');
  if (!/[0-9]/.test(password ?? '')) errors.push('Inclua ao menos um número.');
  if (!/[^A-Za-z0-9]/.test(password ?? '')) errors.push('Inclua ao menos um símbolo.');
  const lower = (password ?? '').toLowerCase();
  const local = context.email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) errors.push('A senha não pode conter o seu e-mail.');
  return { valid: errors.length === 0, errors };
}

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { ...ARGON2_OPTIONS, raw: false });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function needsRehash(hash: string): boolean {
  const { timeCost, memoryCost, parallelism } = ARGON2_OPTIONS;
  return argon2.needsRehash(hash, { timeCost, memoryCost, parallelism });
}
