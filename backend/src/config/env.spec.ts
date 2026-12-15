import { validateEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://x',
  JWT_ACCESS_SECRET: 'a-very-long-random-secret-value-1234567890',
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
};

describe('validateEnv', () => {
  it('aplica valores padrão', () => {
    const env = validateEnv({ ...base });
    expect(env.PORT).toBe(3000);
    expect(env.LOGIN_MAX_ATTEMPTS).toBe(5);
    expect(env.COOKIE_SECURE).toBe(true);
  });

  it('recusa segredo JWT curto e chave de criptografia inválida', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'curto' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => validateEnv({ ...base, DATA_ENCRYPTION_KEY: 'abc' })).toThrow(/DATA_ENCRYPTION_KEY/);
  });

  it('exige configuração segura em produção', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production', MAIL_TRANSPORT: 'log', COOKIE_SECURE: 'false' })).toThrow(
      /MAIL_TRANSPORT[\s\S]*COOKIE_SECURE/,
    );
  });
});
