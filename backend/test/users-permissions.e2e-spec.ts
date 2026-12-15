import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { hashPassword } from '../src/common/security/password';
import { PrismaService } from '../src/prisma/prisma.service';
import { ADMIN, API, RH, createTestApp, login } from './helpers';

describe('Usuários, permissões e isolamento entre empresas (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let rhToken: string;
  const RUN = Date.now().toString(36);
  const NEW_EMAIL = `novo.rh.${RUN}@wisetech.demo`;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    adminToken = (await login(app, ADMIN)).token;
    rhToken = (await login(app, RH)).token;
  });
  afterAll(() => app.close());

  describe('permissões verificadas no back-end', () => {
    it('RH não lista nem cria usuários', async () => {
      const r = await http().get(`${API}/users`).set('Authorization', `Bearer ${rhToken}`).expect(403);
      expect(r.body.code).toBe('FORBIDDEN');
      await http()
        .post(`${API}/users`)
        .set('Authorization', `Bearer ${rhToken}`)
        .send({ name: 'X Y', email: 'x@y.com', roleCode: 'ADMIN', password: 'Senha#Forte2026' })
        .expect(403);
    });

    it('RH não consulta auditoria nem altera configurações, mas lê configurações', async () => {
      await http().get(`${API}/audit-logs`).set('Authorization', `Bearer ${rhToken}`).expect(403);
      await http().put(`${API}/settings/company`).set('Authorization', `Bearer ${rhToken}`).send({ name: 'Hack' }).expect(403);
      await http().get(`${API}/settings`).set('Authorization', `Bearer ${rhToken}`).expect(200);
    });
  });

  describe('gestão de usuários pelo administrador', () => {
    let createdId: string;

    it('cria usuário com troca de senha obrigatória e registra auditoria', async () => {
      const res = await http()
        .post(`${API}/users`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Novo Usuário RH', email: `Novo.RH.${RUN}@WiseTech.demo`, roleCode: 'RH', password: 'Inicial#2026x' })
        .expect(201);
      createdId = res.body.id;
      expect(res.body.email).toBe(NEW_EMAIL);
      expect(res.body.mustChangePassword).toBe(true);
      expect(res.body.passwordHash).toBeUndefined();
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'CREATE', entity: 'user', entityId: createdId } });
      expect(JSON.stringify(log.after)).not.toContain('argon2');
    });

    it('recusa e-mail duplicado, senha fraca e campos desconhecidos', async () => {
      const auth = { Authorization: `Bearer ${adminToken}` };
      const dup = await http().post(`${API}/users`).set(auth).send({ name: 'Dup', email: NEW_EMAIL, roleCode: 'RH', password: 'Inicial#2026x' }).expect(409);
      expect(dup.body.code).toBe('EMAIL_IN_USE');
      await http().post(`${API}/users`).set(auth).send({ name: 'Fraca', email: 'fraca@wisetech.demo', roleCode: 'RH', password: '123' }).expect(400);
      const extra = await http()
        .post(`${API}/users`)
        .set(auth)
        .send({ name: 'Extra', email: 'extra@wisetech.demo', roleCode: 'RH', password: 'Inicial#2026x', companyId: '00000000-0000-0000-0000-000000000000' })
        .expect(400);
      expect(extra.body.code).toBe('VALIDATION_ERROR');
    });

    it('pesquisa e pagina', async () => {
      const res = await http().get(`${API}/users?search=${RUN}&pageSize=1`).set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect(res.body.meta).toMatchObject({ page: 1, pageSize: 1 });
      expect(res.body.data[0].email).toBe(NEW_EMAIL);
    });

    it('alterar perfil encerra as sessões do usuário e é auditado como alteração de permissão', async () => {
      const s = await login(app, { email: NEW_EMAIL, password: 'Inicial#2026x' });
      await http().patch(`${API}/users/${createdId}`).set('Authorization', `Bearer ${adminToken}`).send({ roleCode: 'ADMIN', justification: 'Promoção' }).expect(200);
      await http().get(`${API}/auth/me`).set('Authorization', `Bearer ${s.token}`).expect(401);
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'PERMISSION_CHANGE', entityId: createdId } });
      expect(log.justification).toBe('Promoção');
    });

    it('desativação é lógica: o registro permanece e o login é recusado', async () => {
      await http().patch(`${API}/users/${createdId}`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'INACTIVE' }).expect(200);
      const db = await prisma.user.findUniqueOrThrow({ where: { id: createdId } });
      expect(db.status).toBe('INACTIVE');
      expect(db.deactivatedAt).not.toBeNull();
      await http().post(`${API}/auth/login`).send({ email: NEW_EMAIL, password: 'Inicial#2026x' }).expect(401);
    });

    it('impede o administrador de desativar a si mesmo', async () => {
      const me = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } });
      const r = await http().patch(`${API}/users/${me.id}`).set('Authorization', `Bearer ${adminToken}`).send({ status: 'INACTIVE' }).expect(400);
      expect(r.body.code).toBe('SELF_CHANGE');
    });

    it('lista perfis com suas permissões', async () => {
      const r = await http().get(`${API}/users/roles`).set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect(r.body.map((x: { code: string }) => x.code).sort()).toEqual(['ADMIN', 'RH']);
    });
  });

  describe('isolamento multiempresa', () => {
    let otherToken: string;
    let otherUserId: string;
    let demoAdminId: string;

    beforeAll(async () => {
      const company = await prisma.company.create({ data: { name: `Outra Empresa (TESTE ${RUN})`, isDemo: true } });
      const perms = await prisma.permission.findMany();
      const role = await prisma.role.create({
        data: { companyId: company.id, code: 'ADMIN', name: 'Administrador', permissions: { create: perms.map((p) => ({ permissionId: p.id })) } },
      });
      const other = await prisma.user.create({
        data: { companyId: company.id, roleId: role.id, email: `admin.${RUN}@outra.test`, name: 'Admin Outra', passwordHash: await hashPassword('Outra#Senha2026') },
      });
      otherUserId = other.id;
      otherToken = (await login(app, { email: `admin.${RUN}@outra.test`, password: 'Outra#Senha2026' })).token;
      demoAdminId = (await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } })).id;
    });

    it('não lista usuários de outra empresa', async () => {
      const r = await http().get(`${API}/users?pageSize=100`).set('Authorization', `Bearer ${otherToken}`).expect(200);
      expect(r.body.data.map((u: { id: string }) => u.id)).toEqual([otherUserId]);
    });

    it('não consulta nem altera usuário de outra empresa', async () => {
      await http().get(`${API}/users/${demoAdminId}`).set('Authorization', `Bearer ${otherToken}`).expect(404);
      await http().patch(`${API}/users/${demoAdminId}`).set('Authorization', `Bearer ${otherToken}`).send({ name: 'Invadido' }).expect(404);
      await http().delete(`${API}/users/${demoAdminId}/sessions`).set('Authorization', `Bearer ${otherToken}`).expect(404);
    });

    it('auditoria e configurações retornam apenas dados da própria empresa', async () => {
      const audit = await http().get(`${API}/audit-logs?pageSize=100`).set('Authorization', `Bearer ${otherToken}`).expect(200);
      const company = (await prisma.user.findUniqueOrThrow({ where: { id: otherUserId } })).companyId;
      for (const row of audit.body.data) expect(row.companyId).toBe(company);
      const s = await http().get(`${API}/settings`).set('Authorization', `Bearer ${otherToken}`).expect(200);
      expect(s.body.company.name).toBe(`Outra Empresa (TESTE ${RUN})`);
    });
  });
});
