import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { ADMIN, API, createTestApp, login } from './helpers';

describe('Integridade e auditoria no banco (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let token: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    token = (await login(app, ADMIN)).token;
  });
  afterAll(() => app.close());

  it('trilha de auditoria não pode ser alterada nem excluída (trigger)', async () => {
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'LOGIN' } });
    await expect(prisma.auditLog.update({ where: { id: log.id }, data: { action: 'X' } })).rejects.toThrow(/WTP_IMMUTABLE/);
    await expect(prisma.auditLog.delete({ where: { id: log.id } })).rejects.toThrow(/WTP_IMMUTABLE/);
  });

  it('eventos originais e marcações não podem ser sobrescritos nem excluídos', async () => {
    const employee = await prisma.employee.findFirstOrThrow();
    const event = await prisma.deviceEvent.create({
      data: {
        companyId: employee.companyId,
        source: 'IMPORT',
        externalEmployeeId: employee.externalDeviceId,
        employeeId: employee.id,
        eventTime: new Date('2026-03-02T12:00:00Z'),
        dedupKey: `test-${Date.now()}`,
        rawPayload: { teste: true },
      },
    });
    const record = await prisma.timeRecord.create({
      data: {
        companyId: employee.companyId,
        employeeId: employee.id,
        deviceEventId: event.id,
        recordedAt: event.eventTime,
        referenceDate: new Date('2026-03-02'),
        origin: 'IMPORT',
      },
    });
    // Campo de processamento pode mudar…
    await prisma.deviceEvent.update({ where: { id: event.id }, data: { processingStatus: 'PROCESSED' } });
    // …mas campos de origem, não.
    await expect(prisma.deviceEvent.update({ where: { id: event.id }, data: { eventTime: new Date() } })).rejects.toThrow(/WTP_IMMUTABLE/);
    await expect(prisma.deviceEvent.delete({ where: { id: event.id } })).rejects.toThrow(/WTP_IMMUTABLE/);
    await expect(prisma.timeRecord.update({ where: { id: record.id }, data: { recordedAt: new Date() } })).rejects.toThrow(/WTP_IMMUTABLE/);
    await expect(prisma.timeRecord.delete({ where: { id: record.id } })).rejects.toThrow(/WTP_IMMUTABLE/);
  });

  it('duplicidade de evento por empresa + chave é recusada', async () => {
    const employee = await prisma.employee.findFirstOrThrow();
    const data = {
      companyId: employee.companyId,
      source: 'DEVICE' as const,
      eventTime: new Date(),
      dedupKey: `device-x:serial-${Date.now()}`,
      rawPayload: {},
    };
    await prisma.deviceEvent.create({ data });
    await expect(prisma.deviceEvent.create({ data })).rejects.toThrow();
  });

  it('constraints recusam CPF inválido e movimentação de banco de horas zerada', async () => {
    const e = await prisma.employee.findFirstOrThrow();
    await expect(prisma.employee.update({ where: { id: e.id }, data: { cpf: '123' } })).rejects.toThrow();
    await expect(
      prisma.timeBankTransaction.create({
        data: { companyId: e.companyId, employeeId: e.id, date: new Date(), minutes: 0, type: 'ADJUSTMENT', origin: 'MANUAL', description: 'x' },
      }),
    ).rejects.toThrow();
  });

  it('alteração de configurações é auditada com valores anteriores e novos', async () => {
    await http()
      .put(`${API}/settings/company`)
      .set('Authorization', `Bearer ${token}`)
      .send({ timezone: 'America/Sao_Paulo', justification: 'Teste' })
      .expect(200);
    const r = await http().get(`${API}/audit-logs?action=SETTINGS_CHANGE`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(r.body.data[0].before.timezone).toBe('America/Manaus');
    expect(r.body.data[0].after.timezone).toBe('America/Sao_Paulo');
    await http().put(`${API}/settings/company`).set('Authorization', `Bearer ${token}`).send({ timezone: 'Lua/Base' }).expect(400);
    await http().put(`${API}/settings/company`).set('Authorization', `Bearer ${token}`).send({ timezone: 'America/Manaus' }).expect(200);
  });

  it('health check responde sem autenticação', async () => {
    const r = await http().get(`${API}/health`).expect(200);
    expect(r.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('notificações do usuário: lista e marca como lidas', async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } });
    await prisma.notification.create({
      data: { companyId: admin.companyId, userId: admin.id, type: 'TEST', title: 'Teste', message: 'Notificação de teste' },
    });
    const r = await http().get(`${API}/notifications`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(r.body.unread).toBeGreaterThan(0);
    await http().post(`${API}/notifications/read-all`).set('Authorization', `Bearer ${token}`).expect(200);
    const r2 = await http().get(`${API}/notifications`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(r2.body.unread).toBe(0);
  });
});

describe('Retenção (e2e)', () => {
  it('limpeza remove apenas dados operacionais vencidos e preserva auditoria e marcações', async () => {
    const { createTestApp, login, ADMIN, API } = await import('./helpers');
    const { app, prisma } = await createTestApp();
    const token = (await login(app, ADMIN)).token;
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } });
    await prisma.loginAttempt.create({ data: { email: ADMIN.email, userId: admin.id, success: false, createdAt: new Date('2020-01-01') } });
    const audits = await prisma.auditLog.count();
    const records = await prisma.timeRecord.count();
    const r = await request(app.getHttpServer()).post(`${API}/settings/retention/purge`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(r.body.loginAttempts).toBeGreaterThanOrEqual(1);
    expect(await prisma.timeRecord.count()).toBe(records);
    expect(await prisma.auditLog.count()).toBe(audits + 1); // a própria limpeza é auditada
    await app.close();
  });
});
