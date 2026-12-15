import { z } from 'zod';

/** Validação das variáveis de ambiente. A aplicação não inicia com configuração inválida. */
const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET deve ter ao menos 32 caracteres'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    SESSION_IDLE_TIMEOUT_MINUTES: z.coerce.number().int().min(5).max(1440).default(120),
    DATA_ENCRYPTION_KEY: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'DATA_ENCRYPTION_KEY deve ser 32 bytes em base64'),
    CORS_ORIGINS: z.string().default('http://localhost:5173'),
    APP_PUBLIC_URL: z.string().url().default('http://localhost:5173'),
    COOKIE_SECURE: bool.default(true),
    TRUST_PROXY: bool.default(false),
    LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
    LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
    THROTTLE_LOGIN_PER_MINUTE: z.coerce.number().int().min(1).default(10),
    THROTTLE_DEFAULT_PER_MINUTE: z.coerce.number().int().min(10).default(300),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(240).default(30),
    MAIL_TRANSPORT: z.enum(['log', 'memory', 'smtp', 'disabled']).default('log'),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().optional(),
    SMTP_SECURE: bool.optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().default('WiseTech Point <no-reply@wisetech.local>'),
    SWAGGER_ENABLED: bool.default(true),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    STORAGE_DIR: z.string().default('./storage'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (env.MAIL_TRANSPORT !== 'smtp' && env.MAIL_TRANSPORT !== 'disabled')
        ctx.addIssue({ code: 'custom', path: ['MAIL_TRANSPORT'], message: 'Em produção use MAIL_TRANSPORT=smtp (ou disabled, sem envio de e-mails)' });
      if (!env.COOKIE_SECURE)
        ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'Em produção COOKIE_SECURE deve ser true' });
      if (/dev|change-me|example/i.test(env.JWT_ACCESS_SECRET))
        ctx.addIssue({ code: 'custom', path: ['JWT_ACCESS_SECRET'], message: 'Defina um segredo forte em produção' });
    }
    if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_HOST)
      ctx.addIssue({ code: 'custom', path: ['SMTP_HOST'], message: 'SMTP_HOST é obrigatório com MAIL_TRANSPORT=smtp' });
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuração de ambiente inválida:\n${issues}`);
  }
  return parsed.data;
}
