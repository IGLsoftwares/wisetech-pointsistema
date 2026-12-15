import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { fromLocal, todayIn, addDays } from '../src/common/time/tz';
import { cpfWithCheckDigits } from '../prisma/seed';
import { PrismaService } from '../src/prisma/prisma.service';
import { ADMIN, API, RH, createTestApp, login } from './helpers';

describe('Fases 2–6 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: string;
  let rh: string;
  let companyId: string;
  let tz: string;
  const RUN = Date.now().toString(36);
  const http = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = (await login(app, ADMIN)).token;
    rh = (await login(app, RH)).token;
    const u = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email }, include: { company: true } });
    companyId = u.companyId;
    tz = u.company.timezone;
  });
  afterAll(() => app.close());

  describe('Fase 2 — colaboradores e dashboard', () => {
    let employeeId: string;
    let departmentId: string;
    let positionId: string;
    let scheduleId: string;

    beforeAll(async () => {
      departmentId = (await http().get(`${API}/departments`).set(as(rh)).expect(200)).body[0].id;
      positionId = (await http().get(`${API}/positions`).set(as(rh)).expect(200)).body[0].id;
      scheduleId = (await http().get(`${API}/schedules`).set(as(rh)).expect(200)).body[0].id;
    });

    it('recusa CPF com dígitos inválidos', async () => {
      const r = await http().post(`${API}/employees`).set(as(rh)).send({ fullName: 'Teste CPF', cpf: '123.456.789-00', registration: `X-${RUN}`, positionId, departmentId, admissionDate: '2026-01-05' }).expect(400);
      expect(r.body.code).toBe('INVALID_CPF');
    });

    it('cadastra colaborador com jornada vinculada desde a admissão', async () => {
      const cpf = cpfWithCheckDigits(String(900000000 + (Date.now() % 99999999)).slice(0, 9));
      const r = await http().post(`${API}/employees`).set(as(rh))
        .send({ fullName: `Colaborador Teste ${RUN}`, cpf, registration: `T-${RUN}`, email: '', phone: '(92) 99999-0000', positionId, departmentId, admissionDate: '2026-11-02', scheduleId, externalDeviceId: `EXT-${RUN}` })
        .expect(201);
      employeeId = r.body.id;
      expect(r.body.currentSchedule.id).toBe(scheduleId);
      expect(r.body.phone).toBe('92999990000');
      await http().post(`${API}/employees`).set(as(rh)).send({ fullName: 'Duplicado', cpf, registration: `T2-${RUN}`, positionId, departmentId, admissionDate: '2026-11-02' }).expect(409);
    });

    it('pesquisa por matrícula e filtra por departamento', async () => {
      const r = await http().get(`${API}/employees?search=T-${RUN}&departmentId=${departmentId}`).set(as(rh)).expect(200);
      expect(r.body.data.map((e: { id: string }) => e.id)).toContain(employeeId);
    });

    it('desativação é lógica e preserva histórico', async () => {
      await http().post(`${API}/employees/${employeeId}/deactivate`).set(as(rh)).send({ reason: 'Encerramento do contrato de teste', terminationDate: todayIn(tz) }).expect(201);
      const e = await prisma.employee.findUniqueOrThrow({ where: { id: employeeId } });
      expect(e.status).toBe('INACTIVE');
      const h = await http().get(`${API}/employees/${employeeId}/history`).set(as(rh)).expect(200);
      expect(h.body.map((x: { action: string }) => x.action)).toEqual(expect.arrayContaining(['CREATE', 'DEACTIVATE']));
      await http().post(`${API}/employees/${employeeId}/reactivate`).set(as(rh)).send({ reason: 'Reativação de teste' }).expect(201);
    });

    it('dashboard traz indicadores calculados', async () => {
      const r = await http().get(`${API}/dashboard`).set(as(rh)).expect(200);
      expect(r.body.indicators.totalEmployees).toBeGreaterThanOrEqual(20);
      expect(r.body.charts.daily.length).toBeGreaterThan(0);
      expect(r.body.devices.find((d: { name: string }) => d.name === 'Terminal de ponto — Recepção').status).toBe('NOT_CONFIGURED');
    });
  });

  describe('Fase 3 — jornadas 5x2 e controle de ponto', () => {
    const fixedDays = (minutes: number[]) =>
      [0, 1, 2, 3, 4, 5, 6].map((i) => (minutes[i] ? { dayIndex: i, isWorkday: true, start: '08:00', end: `${String(8 + Math.floor((minutes[i] + 60) / 60)).padStart(2, '0')}:${String((minutes[i] + 60) % 60).padStart(2, '0')}`, breakStart: '12:00', breakEnd: '13:00' } : { dayIndex: i, isWorkday: false }));
    const base = { toleranceEntryMinutes: 5, toleranceExitMinutes: 5, dailyToleranceMinutes: 10, minBreakMinutes: 60, reducedNightHour: false, overtimePolicy: 'MANUAL', timeBankEnabled: false, effectiveFrom: '2026-01-01' };

    it('recusa escala 6x1 (regra 5x2)', async () => {
      const r = await http().post(`${API}/schedules`).set(as(rh)).send({ ...base, name: `6x1 ${RUN}`, type: 'FIXED', days: fixedDays([0, 400, 400, 400, 400, 400, 400]) }).expect(400);
      expect(r.body.code).toBe('LABOR_RULES');
    });

    it('recusa 44h semanais com o limite padrão de 40h', async () => {
      const r = await http().post(`${API}/schedules`).set(as(rh)).send({ ...base, name: `44h ${RUN}`, type: 'FIXED', days: fixedDays([0, 528, 528, 528, 528, 528, 0]) }).expect(400);
      expect(r.body.message).toMatch(/excede/);
    });

    it('cria 5x2 de 40h e versiona com nova vigência', async () => {
      const r = await http().post(`${API}/schedules`).set(as(rh)).send({ ...base, name: `5x2 ${RUN}`, type: 'FIXED', days: fixedDays([0, 480, 480, 480, 480, 480, 0]) }).expect(201);
      expect(r.body.versions[0].weeklyMinutes).toBe(2400);
      const v = await http().post(`${API}/schedules/${r.body.id}/versions`).set(as(rh)).send({ ...base, effectiveFrom: '2026-12-01', changeReason: 'Ajuste de tolerância', toleranceEntryMinutes: 10, days: fixedDays([0, 480, 480, 480, 480, 480, 0]) }).expect(201);
      expect(v.body.versions[0]).toMatchObject({ version: 2, effectiveFrom: '2026-12-01' });
      expect(v.body.versions[1].effectiveTo).toBe('2026-11-30');
    });

    it('lista a apuração diária e mostra detalhes com marcações originais', async () => {
      const from = addDays(todayIn(tz), -10);
      const r = await http().get(`${API}/attendance/days?from=${from}&to=${todayIn(tz)}&pageSize=50`).set(as(rh)).expect(200);
      const day = r.body.data.find((d: { columns: { count: number } }) => d.columns.count >= 2);
      expect(day.columns.entry).toMatch(/^\d{2}:\d{2}/);
      const det = await http().get(`${API}/attendance/days/${day.employeeId}/${day.date}`).set(as(rh)).expect(200);
      expect(det.body.records.length).toBeGreaterThanOrEqual(2);
      expect(det.body.records[0].origin).toBe('DEMO');
    });

    it('correção administrativa: inclui marcação sem alterar as originais e exige justificativa', async () => {
      const emp = await prisma.employee.findFirstOrThrow({ where: { companyId, registration: 'DEMO-001' } });
      const date = addDays(todayIn(tz), -1 - ((new Date().getUTCDay() + 1) % 7 < 2 ? 3 : 0));
      const before = await prisma.timeRecord.findMany({ where: { employeeId: emp.id, referenceDate: new Date(date) } });
      await http().post(`${API}/attendance/adjustments`).set(as(rh)).send({ employeeId: emp.id, date, type: 'ADD_PUNCH', time: '19:30', reason: 'ok' }).expect(400);
      const a = await http().post(`${API}/attendance/adjustments`).set(as(rh)).send({ employeeId: emp.id, date, type: 'ADD_PUNCH', time: '19:30', reason: 'Colaborador esqueceu de registrar' }).expect(201);
      const after = await prisma.timeRecord.findMany({ where: { employeeId: emp.id, referenceDate: new Date(date) } });
      expect(after.length).toBe(before.length + 1);
      for (const b of before) expect(after.find((x) => x.id === b.id)!.recordedAt.toISOString()).toBe(b.recordedAt.toISOString());
      await http().post(`${API}/attendance/adjustments/${a.body.id}/revoke`).set(as(rh)).send({ reason: 'Lançada por engano' }).expect(200);
      expect(await prisma.auditLog.count({ where: { action: 'ATTENDANCE_ADJUSTMENT', entityId: `${emp.id}:${date}` } })).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Fase 4 — ocorrências e banco de horas', () => {
    it('faltas automáticas ficam pendentes e exigem classificação para aprovar', async () => {
      const r = await http().get(`${API}/occurrences?type=ABSENCE&status=PENDING`).set(as(rh)).expect(200);
      expect(r.body.data.length).toBeGreaterThan(0);
      expect(r.body.data.every((o: { type: string }) => o.type === 'ABSENCE')).toBe(true);
      const id = r.body.data[0].id;
      const noClass = await http().post(`${API}/occurrences/${id}/review`).set(as(rh)).send({ decision: 'APPROVED', notes: 'Analisado pelo RH' }).expect(400);
      expect(noClass.body.code).toBe('CLASSIFICATION_REQUIRED');
    });

    it('justificativa com anexo protegido; acesso ao anexo exige permissão e é auditado', async () => {
      const o = (await http().get(`${API}/occurrences?type=ABSENCE&status=PENDING`).set(as(rh)).expect(200)).body.data[0];
      const pdf = Buffer.from('%PDF-1.4\n%teste\n');
      await http().post(`${API}/occurrences/${o.id}/justifications`).set(as(rh)).field('text', 'Atestado médico').attach('file', Buffer.from('nao e pdf'), { filename: 'x.pdf', contentType: 'application/pdf' }).expect(400);
      const j = await http().post(`${API}/occurrences/${o.id}/justifications`).set(as(rh)).field('text', 'Atestado médico apresentado').attach('file', pdf, { filename: 'atestado.pdf', contentType: 'application/pdf' }).expect(201);
      const file = await http().get(`${API}/occurrences/${o.id}/justifications/${j.body.id}/attachment`).set(as(rh)).expect(200);
      expect(file.headers['content-disposition']).toMatch(/attachment/);
      expect(await prisma.auditLog.count({ where: { action: 'DOCUMENT_ACCESS', entityId: j.body.id } })).toBe(1);
      const reviewed = await http().post(`${API}/occurrences/${o.id}/review`).set(as(rh)).send({ decision: 'APPROVED', finalType: 'MEDICAL_CERTIFICATE', allowance: true, notes: 'Atestado válido' }).expect(200);
      expect(reviewed.body).toMatchObject({ status: 'APPROVED', type: 'MEDICAL_CERTIFICATE' });
      const day = await prisma.attendanceDay.findUniqueOrThrow({ where: { employeeId_date: { employeeId: o.employeeId, date: new Date(o.startDate) } } });
      expect(day.balanceMinutes).toBe(0);
    });

    it('hora extra não vai para banco de horas sem banco habilitado na jornada', async () => {
      const ot = (await http().get(`${API}/overtime?status=PENDING`).set(as(rh)).expect(200)).body.data.find((x: { date: string }) => true);
      if (!ot) return;
      const r = await http().post(`${API}/overtime/${ot.id}/review`).set(as(rh)).send({ decision: 'APPROVED', destination: 'TIME_BANK', notes: 'Teste de destino' }).expect(400);
      expect(r.body.code).toBe('TIME_BANK_NOT_ENABLED');
      await http().post(`${API}/overtime/${ot.id}/review`).set(as(rh)).send({ decision: 'APPROVED', destination: 'PAYROLL', ratePercent: 50, notes: 'Pagamento' }).expect(200);
    });

    it('banco de horas: lançamento, extrato com saldo acumulado e estorno sem alterar o original', async () => {
      const emp = await prisma.employee.findFirstOrThrow({ where: { companyId, registration: 'DEMO-002' } });
      const t = await http().post(`${API}/time-bank/transactions`).set(as(rh)).send({ employeeId: emp.id, date: todayIn(tz), minutes: 90, kind: 'CREDIT', description: 'Crédito de teste' }).expect(201);
      await http().post(`${API}/time-bank/transactions`).set(as(rh)).send({ employeeId: emp.id, date: todayIn(tz), minutes: 30, kind: 'COMPENSATION', description: 'Compensação de teste' }).expect(201);
      const st = await http().get(`${API}/time-bank/${emp.id}/statement`).set(as(rh)).expect(200);
      expect(st.body.closingBalanceMinutes - st.body.openingBalanceMinutes).toBe(st.body.transactions.reduce((s: number, x: { minutes: number }) => s + x.minutes, 0));
      await http().post(`${API}/time-bank/transactions/${t.body.id}/reverse`).set(as(rh)).send({ reason: 'Lançado em duplicidade' }).expect(201);
      await http().post(`${API}/time-bank/transactions/${t.body.id}/reverse`).set(as(rh)).send({ reason: 'Segunda vez' }).expect(400);
      expect((await prisma.timeBankTransaction.findUniqueOrThrow({ where: { id: t.body.id } })).minutes).toBe(90);
    });
  });

  describe('Fase 5 — relatórios e importações', () => {
    const period = () => `from=${addDays(todayIn(tz), -15)}&to=${todayIn(tz)}`;

    it.each(['espelho', 'frequencia-mensal', 'faltas', 'atrasos', 'saidas-antecipadas', 'horas-extras', 'banco-de-horas', 'ocorrencias', 'geral', 'comprovantes'])('pré-visualiza o relatório %s', async (type) => {
      const r = await http().get(`${API}/reports/${type}/preview?${period()}`).set(as(rh)).expect(200);
      expect(r.body.meta.generatedBy).toBe('Analista de RH (DEMO)');
      expect(r.body.meta.filters[0].label).toBe('Período');
    });

    it('exporta PDF, XLSX e CSV válidos e registra a exportação', async () => {
      const emp = await prisma.employee.findFirstOrThrow({ where: { companyId, registration: 'DEMO-001' } });
      const pdf = await http().get(`${API}/reports/espelho/export?${period()}&employeeId=${emp.id}&format=pdf`).set(as(rh)).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d: Buffer) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); }).expect(200);
      expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      const xlsx = await http().get(`${API}/reports/geral/export?${period()}&format=xlsx`).set(as(rh)).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d: Buffer) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); }).expect(200);
      expect((xlsx.body as Buffer).subarray(0, 2).toString('hex')).toBe('504b');
      const csv = await http().get(`${API}/reports/atrasos/export?${period()}&format=csv`).set(as(rh)).expect(200);
      expect(csv.text).toContain('WiseTech Point — Atrasos');
      expect(await prisma.auditLog.count({ where: { action: 'EXPORT', entity: 'report' } })).toBeGreaterThanOrEqual(3);
    });

    it('importação: valida, aponta inconsistências e importa somente as linhas válidas', async () => {
      const d = addDays(todayIn(tz), -2).split('-').reverse().join('/');
      // horário único por execução (madrugada, sem marcações de demonstração)
      const m = Math.floor(Date.now() / 60_000) % 280;
      const hh = (x: number) => `0${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
      const ext = `EXT-${RUN}`; // colaborador criado nesta execução (Fase 2): sem marcações anteriores
      const csv = ['id;data;hora', `${ext};${d};${hh(m)}`, `${ext};${d};${hh(m)}`, `9999;${d};${hh(m + 1)}`, `1002;31/02/2026;06:03`, `1003;${d};25:00`, `${ext};${d};${hh(m + 2)}`].join('\n');
      const up = await http().post(`${API}/imports/upload`).set(as(rh)).attach('file', Buffer.from(csv), { filename: `marcacoes-${RUN}.csv`, contentType: 'text/csv' }).expect(201);
      expect(up.body.headers).toEqual(['id', 'data', 'hora']);
      expect(up.body.suggestion).toMatchObject({ employeeColumn: 'id', dateColumn: 'data', timeColumn: 'hora' });
      const v = await http().post(`${API}/imports/${up.body.id}/validate`).set(as(rh)).send({ employeeColumn: 'id', employeeKey: 'EXTERNAL_ID', dateColumn: 'data', timeColumn: 'hora', dateFormat: 'DMY' }).expect(200);
      expect(v.body.counts).toEqual({ VALID: 2, DUPLICATE: 1, ERROR: 3 });
      const errs = await http().get(`${API}/imports/${up.body.id}/items?status=ERROR`).set(as(rh)).expect(200);
      expect(errs.body.data.map((i: { errors: string[] }) => i.errors[0]).join(' ')).toMatch(/não encontrado.*inexistente.*inválida/s);
      const c = await http().post(`${API}/imports/${up.body.id}/confirm`).set(as(rh)).expect(200);
      expect(c.body).toMatchObject({ status: 'CONFIRMED', importedRows: 2, errorRows: 3 });
      // Reimportar o mesmo arquivo: nada é duplicado
      const up2 = await http().post(`${API}/imports/upload`).set(as(rh)).attach('file', Buffer.from(csv), { filename: 'de-novo.csv', contentType: 'text/csv' }).expect(201);
      expect(up2.body.warning).toMatch(/já foi importado/);
      const v2 = await http().post(`${API}/imports/${up2.body.id}/validate`).set(as(rh)).send({ employeeColumn: 'id', employeeKey: 'EXTERNAL_ID', dateColumn: 'data', timeColumn: 'hora', dateFormat: 'DMY' }).expect(200);
      expect(v2.body.counts.VALID ?? 0).toBe(0);
    });

    it('recusa formato não suportado', async () => {
      await http().post(`${API}/imports/upload`).set(as(rh)).attach('file', Buffer.from('x'), { filename: 'a.pdf', contentType: 'application/pdf' }).expect(400);
    });
  });

  describe('Fase 6 — equipamentos', () => {
    it('RH consulta mas não cadastra equipamentos', async () => {
      await http().get(`${API}/devices`).set(as(rh)).expect(200);
      await http().post(`${API}/devices`).set(as(rh)).send({ name: 'X', connector: 'DEMO' }).expect(403);
    });

    it('credenciais ficam criptografadas e nunca são devolvidas', async () => {
      const r = await http().post(`${API}/devices`).set(as(admin)).send({ name: `ISAPI ${RUN}`, connector: 'ISAPI', host: '127.0.0.1', port: 1, useHttps: false, username: 'admin', password: 'SenhaDoEquip#1' }).expect(201);
      expect(JSON.stringify(r.body)).not.toContain('SenhaDoEquip');
      expect(r.body.hasPassword).toBe(true);
      const db = await prisma.device.findUniqueOrThrow({ where: { id: r.body.id } });
      expect(db.credentialsEncrypted).not.toContain('SenhaDoEquip');
      const t = await http().post(`${API}/devices/${r.body.id}/test`).set(as(admin)).expect(200);
      expect(t.body.ok).toBe(false);
      expect((await prisma.device.findUniqueOrThrow({ where: { id: r.body.id } })).status).toBe('OFFLINE');
      const log = await prisma.auditLog.findFirstOrThrow({ where: { entity: 'device', entityId: r.body.id, action: 'CREATE' } });
      expect(JSON.stringify(log.after)).not.toContain('SenhaDoEquip');
    });

    it('adaptador demonstrativo sincroniza de forma idempotente', async () => {
      const d = await http().post(`${API}/devices`).set(as(admin)).send({ name: `Demo ${RUN}`, connector: 'DEMO' }).expect(201);
      expect(d.body.isDemo).toBe(true);
      const s1 = await http().post(`${API}/devices/${d.body.id}/sync`).set(as(admin)).expect(200);
      expect(s1.body.status).toBe('SUCCESS');
      const logs = await http().get(`${API}/devices/${d.body.id}/sync-logs`).set(as(admin)).expect(200);
      expect(logs.body.length).toBe(1);
    });

    it('push HTTP: aceita somente com o token do equipamento e não duplica', async () => {
      const d = await http().post(`${API}/devices`).set(as(admin)).send({ name: `Push ${RUN}`, connector: 'PUSH_SDK' }).expect(201);
      const url = new URL(d.body.pushUrl).pathname;
      const ev = { dateTime: fromLocal(addDays(todayIn(tz), -1), 7 * 60 + 33, tz).toISOString(), AccessControllerEvent: { subEventType: 75, employeeNoString: '1005', serialNo: Number(Date.now() % 1e9), picture: 'xxx' } };
      await http().post(url.replace(/[^/]+$/, 'token-invalido')).send(ev).expect(401);
      const r1 = await http().post(url).send(ev).expect(200);
      expect(r1.body).toMatchObject({ accepted: true, inserted: 1 });
      const r2 = await http().post(url).send(ev).expect(200);
      expect(r2.body).toMatchObject({ accepted: true, inserted: 0, duplicates: 1 });
      const stored = await prisma.deviceEvent.findFirstOrThrow({ where: { deviceId: d.body.id } });
      expect(JSON.stringify(stored.rawPayload)).not.toContain('picture');
      expect((await prisma.device.findUniqueOrThrow({ where: { id: d.body.id } })).status).toBe('ONLINE');
    });

    it('evento sem colaborador fica pendente e é reprocessado após o cadastro do ID', async () => {
      const d = await http().post(`${API}/devices`).set(as(admin)).send({ name: `Push2 ${RUN}`, connector: 'PUSH_SDK' }).expect(201);
      const url = new URL(d.body.pushUrl).pathname;
      const ext = `NOVO-${RUN}`;
      await http().post(url).send({ dateTime: fromLocal(addDays(todayIn(tz), -1), 8 * 60, tz).toISOString(), AccessControllerEvent: { subEventType: 75, employeeNoString: ext, serialNo: 1 } }).expect(200);
      expect((await http().get(`${API}/devices/${d.body.id}`).set(as(admin)).expect(200)).body.unmatched).toBe(1);
      const emp = await prisma.employee.findFirstOrThrow({ where: { companyId, registration: 'DEMO-010' } });
      await prisma.employee.update({ where: { id: emp.id }, data: { externalDeviceId: ext } });
      const rp = await http().post(`${API}/devices/${d.body.id}/reprocess`).set(as(admin)).expect(200);
      expect(rp.body).toMatchObject({ pending: 1, processed: 1 });
      await http().post(`${API}/devices/${d.body.id}/reprocess`).set(as(admin)).expect(200).expect((r) => expect(r.body.pending).toBe(0));
      await prisma.employee.update({ where: { id: emp.id }, data: { externalDeviceId: '1010' } });
    });
  });

  it('isolamento: outra empresa não vê colaboradores desta', async () => {
    const other = await prisma.company.create({ data: { name: `Isolada ${RUN}`, isDemo: true } });
    const perms = await prisma.permission.findMany();
    const role = await prisma.role.create({ data: { companyId: other.id, code: 'ADMIN', name: 'Admin', permissions: { create: perms.map((p) => ({ permissionId: p.id })) } } });
    const { hashPassword } = await import('../src/common/security/password');
    await prisma.user.create({ data: { companyId: other.id, roleId: role.id, email: `iso.${RUN}@x.test`, name: 'Iso', passwordHash: await hashPassword('Isolada#2026x') } });
    const t = (await login(app, { email: `iso.${RUN}@x.test`, password: 'Isolada#2026x' })).token;
    expect((await http().get(`${API}/employees`).set(as(t)).expect(200)).body.meta.total).toBe(0);
    const demo = await prisma.employee.findFirstOrThrow({ where: { companyId } });
    await http().get(`${API}/employees/${demo.id}`).set(as(t)).expect(404);
    await http().get(`${API}/attendance/month?employeeId=${demo.id}&month=2026-12`).set(as(t)).expect(404);
    expect((await http().get(`${API}/occurrences`).set(as(t)).expect(200)).body.meta.total).toBe(0);
  });
});
