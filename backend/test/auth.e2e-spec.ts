import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { hashPassword } from '../src/common/security/password';
import { PrismaService } from '../src/prisma/prisma.service';
import { MailService } from '../src/modules/mail/mail.service';
import { ADMIN, API, RH, createTestApp, login, refreshCookieFrom } from './helpers';

describe('Autenticação (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let mail: MailService;
  let companyId: string;
  let rhRoleId: string;

  /** Cria um usuário descartável para testes que alteram estado (bloqueio, senha). */
  async function tempUser(suffix: string, password = 'Temporaria@2026') {
    const email = `tmp-${suffix}-${Date.now()}@wisetech.demo`;
    await prisma.user.create({
      data: { companyId, roleId: rhRoleId, email, name: `Temp ${suffix}`, passwordHash: await hashPassword(password) },
    });
    return { email, password };
  }

  beforeAll(async () => {
    ({ app, prisma, mail } = await createTestApp());
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } });
    companyId = admin.companyId;
    rhRoleId = (await prisma.role.findUniqueOrThrow({ where: { companyId_code: { companyId, code: 'RH' } } })).id;
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('faz login, devolve token de acesso e define cookie httpOnly restrito', async () => {
    const res = await http().post(`${API}/auth/login`).send(ADMIN).expect(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeUndefined(); // refresh token nunca no corpo
    expect(res.body.user).toMatchObject({ email: ADMIN.email, role: { code: 'ADMIN' } });
    expect(res.body.user.passwordHash).toBeUndefined();
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('wtp_rt='))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
  });

  it('aceita e-mail com maiúsculas e espaços', async () => {
    await http().post(`${API}/auth/login`).send({ email: '  ADMIN@WiseTech.demo ', password: ADMIN.password }).expect(200);
  });

  it('recusa senha errada e e-mail inexistente com a mesma mensagem', async () => {
    const a = await http().post(`${API}/auth/login`).send({ email: ADMIN.email, password: 'Errada@12345' }).expect(401);
    const b = await http().post(`${API}/auth/login`).send({ email: 'ninguem@x.com', password: 'Errada@12345' }).expect(401);
    expect(a.body.message).toBe(b.body.message);
    expect(a.body.code).toBe('INVALID_CREDENTIALS');
    await prisma.user.update({ where: { email: ADMIN.email }, data: { failedLoginCount: 0 } });
  });

  it('registra as tentativas de login (sucesso e falha)', async () => {
    const attempts = await prisma.loginAttempt.findMany({ where: { email: ADMIN.email } });
    expect(attempts.some((a) => a.success)).toBe(true);
    expect(attempts.some((a) => !a.success && a.reason === 'INVALID_PASSWORD')).toBe(true);
  });

  it('bloqueia a conta após tentativas excessivas, mesmo com a senha correta', async () => {
    const u = await tempUser('lock');
    for (let i = 0; i < 5; i++) await http().post(`${API}/auth/login`).send({ email: u.email, password: 'Errada@99999' }).expect(401);
    const locked = await http().post(`${API}/auth/login`).send(u).expect(423);
    expect(locked.body.code).toBe('ACCOUNT_LOCKED');
    const log = await prisma.auditLog.findFirst({ where: { action: 'ACCOUNT_LOCKED', user: { email: u.email } } });
    expect(log).not.toBeNull();
  });

  it('protege rotas sem token e com token inválido', async () => {
    await http().get(`${API}/auth/me`).expect(401);
    const res = await http().get(`${API}/auth/me`).set('Authorization', 'Bearer abc.def.ghi').expect(401);
    expect(res.body.code).toBe('TOKEN_INVALID');
  });

  it('/auth/me devolve perfil e permissões', async () => {
    const { token } = await login(app, RH);
    const res = await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(res.body.role.code).toBe('RH');
    expect(res.body.permissions).toContain('employees.read');
    expect(res.body.permissions).not.toContain('users.manage');
  });

  it('renova a sessão com rotação do refresh token', async () => {
    const { cookie } = await login(app, ADMIN);
    const r1 = await http().post(`${API}/auth/refresh`).set('Cookie', cookie).expect(200);
    const cookie2 = refreshCookieFrom(r1)!;
    expect(cookie2).toBeDefined();
    expect(cookie2).not.toEqual(cookie);
    await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${r1.body.accessToken}`).expect(200);
    await http().post(`${API}/auth/refresh`).set('Cookie', cookie2).expect(200);
  });

  it('corrida entre abas: token anterior dentro de 30 s recebe novo acesso sem trocar o cookie', async () => {
    const { cookie } = await login(app, ADMIN);
    const r1 = await http().post(`${API}/auth/refresh`).set('Cookie', cookie).expect(200);
    const race = await http().post(`${API}/auth/refresh`).set('Cookie', cookie).expect(200);
    expect(race.body.accessToken).toBeDefined();
    expect(refreshCookieFrom(race)).toBeUndefined(); // cookie da outra aba é mantido
    await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${race.body.accessToken}`).expect(200);
    await http().post(`${API}/auth/refresh`).set('Cookie', refreshCookieFrom(r1)!).expect(200);
  });

  /** Envelhece a última rotação da sessão para simular a passagem do tempo. */
  async function ageRotation(accessToken: string) {
    const sid = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString()).sid as string;
    await prisma.session.update({ where: { id: sid }, data: { rotatedAt: new Date(Date.now() - 120_000) } });
    return sid;
  }

  it('resposta de renovação perdida: o token anterior recupera a sessão e invalida o sucessor não utilizado', async () => {
    const { cookie: a, token } = await login(app, ADMIN);
    const lost = await http().post(`${API}/auth/refresh`).set('Cookie', a).expect(200); // resposta "perdida" pelo navegador
    await ageRotation(token);
    const recovered = await http().post(`${API}/auth/refresh`).set('Cookie', a).expect(200);
    const c = refreshCookieFrom(recovered)!;
    expect(c).toBeDefined();
    await http().post(`${API}/auth/refresh`).set('Cookie', c).expect(200);
    // O sucessor perdido (nunca usado pelo cliente legítimo) agora é tratado como reutilização.
    await http().post(`${API}/auth/refresh`).set('Cookie', refreshCookieFrom(lost)!).expect(401);
  });

  it('detecta reutilização de refresh token antigo e encerra a sessão', async () => {
    const { cookie: a, token } = await login(app, ADMIN);
    const rB = await http().post(`${API}/auth/refresh`).set('Cookie', a).expect(200);
    const rC = await http().post(`${API}/auth/refresh`).set('Cookie', refreshCookieFrom(rB)!).expect(200);
    const sid = await ageRotation(token);
    await http().post(`${API}/auth/refresh`).set('Cookie', a).expect(401); // "A" já foi aposentado
    await http().post(`${API}/auth/refresh`).set('Cookie', refreshCookieFrom(rC)!).expect(401);
    await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${rC.body.accessToken}`).expect(401);
    expect(await prisma.auditLog.count({ where: { action: 'SESSION_REUSE_DETECTED', entityId: sid } })).toBe(1);
  });

  it('logout encerra a sessão imediatamente (token de acesso deixa de valer)', async () => {
    const { token, cookie } = await login(app, ADMIN);
    await http().post(`${API}/auth/logout`).set('Authorization', `Bearer ${token}`).expect(200);
    await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${token}`).expect(401);
    await http().post(`${API}/auth/refresh`).set('Cookie', cookie).expect(401);
    expect(await prisma.auditLog.count({ where: { action: 'LOGOUT' } })).toBeGreaterThan(0);
  });

  it('lista e encerra sessões do próprio usuário', async () => {
    const u = await tempUser('sessions');
    const a = await login(app, u);
    const b = await login(app, u);
    const list = await http().get(`${API}/auth/sessions`).set('Authorization', `Bearer ${a.token}`).expect(200);
    expect(list.body.find((s: { current: boolean }) => s.current)).toBeDefined();
    await http().delete(`${API}/auth/sessions`).set('Authorization', `Bearer ${a.token}`).expect(200);
    await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${b.token}`).expect(401);
    await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${a.token}`).expect(200);
  });

  it('expira sessão por inatividade', async () => {
    const u = await tempUser('idle');
    const { token } = await login(app, u);
    const s = await prisma.session.findFirstOrThrow({ where: { user: { email: u.email }, revokedAt: null }, orderBy: { createdAt: 'desc' } });
    await prisma.session.update({ where: { id: s.id }, data: { lastUsedAt: new Date(Date.now() - 3 * 3_600_000) } });
    await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${token}`).expect(401);
  });

  describe('recuperação de senha', () => {
    it('responde igual para e-mail existente e inexistente', async () => {
      const before = mail.outbox.length;
      const a = await http().post(`${API}/auth/forgot-password`).send({ email: 'nao-existe@x.com' }).expect(202);
      expect(mail.outbox.length).toBe(before);
      const u = await tempUser('forgot-same');
      const b = await http().post(`${API}/auth/forgot-password`).send({ email: u.email }).expect(202);
      expect(a.body.message).toBe(b.body.message);
      expect(mail.outbox.length).toBe(before + 1);
    });

    it('redefine a senha com token temporário de uso único e encerra sessões', async () => {
      const u = await tempUser('reset');
      const session = await login(app, u);
      await http().post(`${API}/auth/forgot-password`).send({ email: u.email }).expect(202);
      const msg = mail.outbox.filter((m) => m.to === u.email).pop()!;
      const token = decodeURIComponent(/token=([^\s"]+)/.exec(msg.text)![1]);
      // Token armazenado apenas como hash
      expect(await prisma.passwordResetToken.count({ where: { tokenHash: token } })).toBe(0);

      const weak = await http().post(`${API}/auth/reset-password`).send({ token, password: 'fraca' }).expect(400);
      expect(weak.body.code).toBe('WEAK_PASSWORD');

      await http().post(`${API}/auth/reset-password`).send({ token, password: 'NovaSenha#2026' }).expect(200);
      await http().post(`${API}/auth/reset-password`).send({ token, password: 'OutraSenha#2026' }).expect(400);
      await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${session.token}`).expect(401);
      await http().post(`${API}/auth/login`).send({ email: u.email, password: 'NovaSenha#2026' }).expect(200);
    });

    it('recusa token expirado', async () => {
      const u = await tempUser('expired');
      await http().post(`${API}/auth/forgot-password`).send({ email: u.email }).expect(202);
      const token = decodeURIComponent(/token=([^\s"]+)/.exec(mail.outbox.filter((m) => m.to === u.email).pop()!.text)![1]);
      await prisma.passwordResetToken.updateMany({ where: { user: { email: u.email } }, data: { expiresAt: new Date(Date.now() - 1000) } });
      const res = await http().post(`${API}/auth/reset-password`).send({ token, password: 'NovaSenha#2026' }).expect(400);
      expect(res.body.code).toBe('RESET_TOKEN_INVALID');
    });
  });

  describe('troca de senha', () => {
    it('exige a senha atual, aplica a política e mantém só a sessão atual', async () => {
      const u = await tempUser('change');
      const a = await login(app, u);
      const b = await login(app, u);
      const auth = { Authorization: `Bearer ${a.token}` };
      await http().post(`${API}/auth/change-password`).set(auth).send({ currentPassword: 'Errada@2026x', newPassword: 'NovaSenha#2026' }).expect(403);
      await http().post(`${API}/auth/change-password`).set(auth).send({ currentPassword: u.password, newPassword: 'fraca' }).expect(400);
      await http().post(`${API}/auth/change-password`).set(auth).send({ currentPassword: u.password, newPassword: 'NovaSenha#2026' }).expect(200);
      await http().get(`${API}/auth/me`).set(auth).expect(200);
      await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${b.token}`).expect(401);
    });

    it('bloqueia o uso do sistema enquanto a troca obrigatória estiver pendente', async () => {
      const u = await tempUser('must-change');
      await prisma.user.update({ where: { email: u.email }, data: { mustChangePassword: true } });
      const { token } = await login(app, u);
      const auth = { Authorization: `Bearer ${token}` };
      await http().get(`${API}/auth/me`).set(auth).expect(200);
      const blocked = await http().get(`${API}/settings`).set(auth).expect(403);
      expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
      await http().post(`${API}/auth/change-password`).set(auth).send({ currentPassword: u.password, newPassword: 'NovaSenha#2026' }).expect(200);
      await http().get(`${API}/settings`).set(auth).expect(200);
    });
  });
});
