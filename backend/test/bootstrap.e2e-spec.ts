import { NestExpressApplication } from '@nestjs/platform-express';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { API, createTestApp, login } from './helpers';

/** Inicialização de produção: cria empresa + administrador, sem dados de demonstração. */
describe('Bootstrap de produção (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const run = Date.now().toString(36);
  const email = `admin.${run}@escritorio.test`;

  function bootstrap(extra: Record<string, string>) {
    return execFileSync('npx', ['ts-node', '--transpile-only', 'prisma/bootstrap.ts'], {
      cwd: resolve(__dirname, '..'),
      env: {
        ...process.env,
        BOOTSTRAP_COMPANY_NAME: `Escritório ${run}`,
        BOOTSTRAP_ADMIN_NAME: 'Administrador Inicial',
        BOOTSTRAP_ADMIN_EMAIL: email,
        BOOTSTRAP_ADMIN_PASSWORD: 'Inicial#Forte2026',
        ...extra,
      },
      encoding: 'utf8',
      stdio: 'pipe',
    });
  }

  beforeAll(async () => ({ app, prisma } = await createTestApp()));
  afterAll(() => app.close());

  it('recusa senha inicial fraca', () => {
    expect(() => bootstrap({ BOOTSTRAP_ADMIN_PASSWORD: 'fraca' })).toThrow();
  });

  it('cria empresa, perfis e administrador sem colaboradores fictícios', async () => {
    expect(bootstrap({})).toContain('Administrador');
    const admin = await prisma.user.findUniqueOrThrow({ where: { email }, include: { role: true, company: true } });
    expect(admin.role.code).toBe('ADMIN');
    expect(admin.mustChangePassword).toBe(true);
    expect(admin.company.isDemo).toBe(false);
    expect(await prisma.employee.count({ where: { companyId: admin.companyId } })).toBe(0);
    expect(await prisma.role.count({ where: { companyId: admin.companyId } })).toBe(2);
    expect(await prisma.department.count({ where: { companyId: admin.companyId } })).toBe(5);
  });

  it('não altera dados quando o e-mail já existe', () => {
    expect(() => bootstrap({})).toThrow();
  });

  it('o administrador inicial entra e precisa trocar a senha', async () => {
    const { token } = await login(app, { email, password: 'Inicial#Forte2026' });
    const r = await request(app.getHttpServer()).get(`${API}/users`).set('Authorization', `Bearer ${token}`).expect(403);
    expect(r.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });
});
