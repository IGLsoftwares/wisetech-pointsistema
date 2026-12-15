import { execSync } from 'node:child_process';
import { config } from 'dotenv';
import { resolve } from 'node:path';

/**
 * Prepara o banco de testes de forma NÃO destrutiva: aplica migrations pendentes e o
 * seed idempotente. Os testes criam dados únicos por execução, portanto podem ser
 * reexecutados sem limpar o banco.
 */
export default function globalSetup() {
  const env = config({ path: resolve(__dirname, '../.env.test'), override: true, quiet: true } as never).parsed ?? {};
  if (!/_test(\?|$)/.test(env.DATABASE_URL ?? '')) throw new Error('DATABASE_URL de teste deve apontar para um banco *_test');
  const opts = { cwd: resolve(__dirname, '..'), env: { ...process.env, ...env }, stdio: 'pipe' as const };
  execSync('npx prisma migrate deploy', opts);
  execSync('npx ts-node --transpile-only prisma/seed.ts', opts);
}
