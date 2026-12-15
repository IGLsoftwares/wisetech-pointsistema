/**
 * Seed de DEMONSTRAÇÃO do WiseTech Point.
 *
 * Todos os dados são FICTÍCIOS e marcados como demonstração:
 *  - empresa com is_demo = true e nome "(DEMONSTRAÇÃO)";
 *  - colaboradores com is_demo = true, matrícula "DEMO-xxx";
 *  - CPFs sintéticos da faixa 000.000.0xx-xx (dígitos verificadores válidos, sem titular real);
 *  - e-mails no domínio reservado ".invalid" (RFC 2606 — nunca entregáveis).
 *
 * O seed é idempotente: pode ser executado várias vezes sem duplicar registros.
 * Não executar em produção com dados reais (use SEED_ALLOW_PRODUCTION=true apenas para
 * criar a estrutura base em um ambiente novo).
 */
import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client';
import { createPgAdapter } from '../src/prisma/pg-adapter';
import { hashPassword } from '../src/common/security/password';
import { ensureCompanyBaseData, ensurePermissions } from './base-data';
import { seedDemoActivity } from './seed-demo-activity';

const prisma = new PrismaClient({ adapter: createPgAdapter(process.env.DATABASE_URL!) });

const DEMO_COMPANY_CNPJ = '00000000000191'; // CNPJ sintético de demonstração
const DEFAULT_PASSWORD = process.env.SEED_DEFAULT_PASSWORD ?? 'WiseTech@2026';

/** Calcula os dígitos verificadores de um CPF a partir de uma base de 9 dígitos. */
export function cpfWithCheckDigits(base9: string): string {
  const digits = base9.split('').map(Number);
  const calc = (arr: number[], factor: number) => {
    const sum = arr.reduce((acc, d, i) => acc + d * (factor - i), 0);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  const d1 = calc(digits, 10);
  const d2 = calc([...digits, d1], 11);
  return base9 + d1 + d2;
}

const hm = (h: number, m = 0) => h * 60 + m;

interface DayDef {
  start: number;
  end: number;
  breakStart?: number;
  breakEnd?: number;
}

function expected(d: DayDef): number {
  const span = d.end >= d.start ? d.end - d.start : 1440 - d.start + d.end;
  const br = d.breakStart !== undefined && d.breakEnd !== undefined ? d.breakEnd - d.breakStart : 0;
  return span - br;
}

const SCHEDULES: {
  name: string;
  description: string;
  weekdays: DayDef;
  tolEntry: number;
  tolExit: number;
  dailyTol: number;
  minBreak: number;
  legalInstrument: string;
}[] = [
  {
    name: 'Comercial 08h–17h (seg. a sex.)',
    description: 'Jornada de 8h diárias com 1h de intervalo — 40h semanais',
    weekdays: { start: hm(8), end: hm(17), breakStart: hm(12), breakEnd: hm(13) },
    tolEntry: 5,
    tolExit: 5,
    dailyTol: 10,
    minBreak: 60,
    legalInstrument: 'Parâmetros de demonstração — validar com o instrumento aplicável (CLT/CCT/acordo)',
  },
  {
    name: 'Estágio 6h (13h–19h)',
    description: 'Jornada de estágio de 6h diárias — 30h semanais, sem intervalo obrigatório',
    weekdays: { start: hm(13), end: hm(19) },
    tolEntry: 5,
    tolExit: 5,
    dailyTol: 10,
    minBreak: 0,
    legalInstrument: 'Parâmetros de demonstração — validar com o termo de compromisso de estágio',
  },
  {
    name: 'Recepção 07h–16h (seg. a sex.)',
    description: 'Jornada de 8h diárias com 1h de intervalo — 40h semanais',
    weekdays: { start: hm(7), end: hm(16), breakStart: hm(11), breakEnd: hm(12) },
    tolEntry: 5,
    tolExit: 5,
    dailyTol: 10,
    minBreak: 60,
    legalInstrument: 'Parâmetros de demonstração — validar com o instrumento aplicável (CLT/CCT/acordo)',
  },
];

/** 20 colaboradores fictícios. */
const EMPLOYEES: { name: string; position: string; department: string; schedule: number; admission: string }[] = [
  { name: 'Ana Beatriz Lacerda (DEMO)', position: 'Advogado', department: 'Jurídico', schedule: 0, admission: '2019-03-11' },
  { name: 'Bruno Henrique Tavares (DEMO)', position: 'Advogado associado', department: 'Jurídico', schedule: 0, admission: '2017-08-01' },
  { name: 'Carla Menezes Duarte (DEMO)', position: 'Advogado', department: 'Jurídico', schedule: 0, admission: '2021-02-15' },
  { name: 'Daniel Souza Prado (DEMO)', position: 'Advogado', department: 'Jurídico', schedule: 0, admission: '2022-06-06' },
  { name: 'Eduarda Fonseca Lima (DEMO)', position: 'Advogado associado', department: 'Jurídico', schedule: 0, admission: '2016-01-18' },
  { name: 'Felipe Andrade Rocha (DEMO)', position: 'Advogado', department: 'Jurídico', schedule: 0, admission: '2023-04-03' },
  { name: 'Gabriela Martins Costa (DEMO)', position: 'Assistente jurídico', department: 'Jurídico', schedule: 0, admission: '2020-09-14' },
  { name: 'Heitor Campos Ribeiro (DEMO)', position: 'Assistente jurídico', department: 'Jurídico', schedule: 0, admission: '2024-01-08' },
  { name: 'Isabela Nogueira Pires (DEMO)', position: 'Estagiário de Direito', department: 'Jurídico', schedule: 1, admission: '2025-02-03' },
  { name: 'João Pedro Albuquerque (DEMO)', position: 'Estagiário de Direito', department: 'Jurídico', schedule: 1, admission: '2025-03-10' },
  { name: 'Larissa Teixeira Moura (DEMO)', position: 'Estagiário de Direito', department: 'Jurídico', schedule: 1, admission: '2025-08-04' },
  { name: 'Marcelo Vieira Santana (DEMO)', position: 'Estagiário de Direito', department: 'Jurídico', schedule: 1, admission: '2026-02-02' },
  { name: 'Natália Barros Freitas (DEMO)', position: 'Secretário', department: 'Administrativo', schedule: 0, admission: '2018-05-21' },
  { name: 'Otávio Ramos Cardoso (DEMO)', position: 'Auxiliar administrativo', department: 'Administrativo', schedule: 0, admission: '2022-10-17' },
  { name: 'Paula Regina Azevedo (DEMO)', position: 'Auxiliar administrativo', department: 'Financeiro', schedule: 0, admission: '2021-07-05' },
  { name: 'Rafael Monteiro Dias (DEMO)', position: 'Outros', department: 'Financeiro', schedule: 0, admission: '2019-11-25' },
  { name: 'Sabrina Lopes Carvalho (DEMO)', position: 'Recepcionista', department: 'Atendimento', schedule: 2, admission: '2023-09-11' },
  { name: 'Thiago Moreira Batista (DEMO)', position: 'Recepcionista', department: 'Atendimento', schedule: 2, admission: '2024-05-13' },
  { name: 'Vanessa Cunha Araújo (DEMO)', position: 'Auxiliar administrativo', department: 'Recursos Humanos', schedule: 0, admission: '2020-03-02' },
  { name: 'William Pacheco Neves (DEMO)', position: 'Secretário', department: 'Recursos Humanos', schedule: 0, admission: '2022-01-24' },
];

/**
 * Feriados de demonstração (2026). Devem ser conferidos e complementados pelo RH
 * conforme o calendário oficial do município/estado antes do uso em produção.
 */
const HOLIDAYS_2026: { date: string; name: string; type: 'NATIONAL' | 'STATE' | 'MUNICIPAL'; recurring: boolean }[] = [
  { date: '2026-01-01', name: 'Confraternização Universal', type: 'NATIONAL', recurring: true },
  { date: '2026-04-03', name: 'Sexta-feira Santa', type: 'NATIONAL', recurring: false },
  { date: '2026-04-21', name: 'Tiradentes', type: 'NATIONAL', recurring: true },
  { date: '2026-05-01', name: 'Dia do Trabalho', type: 'NATIONAL', recurring: true },
  { date: '2026-09-07', name: 'Independência do Brasil', type: 'NATIONAL', recurring: true },
  { date: '2026-10-12', name: 'Nossa Senhora Aparecida', type: 'NATIONAL', recurring: true },
  { date: '2026-11-02', name: 'Finados', type: 'NATIONAL', recurring: true },
  { date: '2026-11-15', name: 'Proclamação da República', type: 'NATIONAL', recurring: true },
  { date: '2026-11-20', name: 'Dia Nacional de Zumbi e da Consciência Negra', type: 'NATIONAL', recurring: true },
  { date: '2026-12-25', name: 'Natal', type: 'NATIONAL', recurring: true },
  { date: '2026-09-05', name: 'Elevação do Amazonas à categoria de Província', type: 'STATE', recurring: true },
  { date: '2026-10-24', name: 'Aniversário de Manaus', type: 'MUNICIPAL', recurring: true },
  { date: '2026-12-08', name: 'Nossa Senhora da Conceição', type: 'MUNICIPAL', recurring: true },
];

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    throw new Error('Seed de demonstração bloqueado em produção. Defina SEED_ALLOW_PRODUCTION=true conscientemente.');
  }
  console.log('▶ WiseTech Point — seed de demonstração');

  await ensurePermissions(prisma);

  // Empresa ------------------------------------------------------------------
  const company = await prisma.company.upsert({
    where: { cnpj: DEMO_COMPANY_CNPJ },
    update: {},
    create: {
      name: 'Escritório de Advocacia (DEMONSTRAÇÃO)',
      legalName: 'Escritório Fictício de Advocacia — Ambiente de Demonstração',
      cnpj: DEMO_COMPANY_CNPJ,
      timezone: 'America/Manaus',
      isDemo: true,
    },
  });

  const { roleIds, departments, positions } = await ensureCompanyBaseData(prisma, company.id);

  // Usuários -----------------------------------------------------------------
  const passwordHash = await hashPassword(DEFAULT_PASSWORD);
  const users = [
    { email: 'admin@wisetech.demo', name: 'Administrador (DEMO)', role: 'ADMIN' },
    { email: 'rh@wisetech.demo', name: 'Analista de RH (DEMO)', role: 'RH' },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { companyId: company.id, roleId: roleIds[u.role], email: u.email, name: u.name, passwordHash, passwordChangedAt: new Date() },
    });
  }

  // Jornadas (versão 1, vigente desde 01/01/2016) ------------------------------
  const scheduleIds: string[] = [];
  for (const s of SCHEDULES) {
    const schedule = await prisma.workSchedule.upsert({
      where: { companyId_name: { companyId: company.id, name: s.name } },
      update: {},
      create: { companyId: company.id, name: s.name, description: s.description, type: 'FIXED' },
    });
    scheduleIds.push(schedule.id);
    const existing = await prisma.workScheduleVersion.findUnique({ where: { scheduleId_version: { scheduleId: schedule.id, version: 1 } } });
    if (!existing) {
      const dayMinutes = expected(s.weekdays);
      await prisma.workScheduleVersion.create({
        data: {
          scheduleId: schedule.id,
          version: 1,
          effectiveFrom: new Date('2016-01-01'),
          weeklyMinutes: dayMinutes * 5,
          toleranceEntryMinutes: s.tolEntry,
          toleranceExitMinutes: s.tolExit,
          dailyToleranceMinutes: s.dailyTol,
          minBreakMinutes: s.minBreak,
          overtimePolicy: 'MANUAL',
          timeBankEnabled: false,
          legalInstrument: s.legalInstrument,
          changeReason: 'Versão inicial (seed de demonstração)',
          days: {
            create: [0, 1, 2, 3, 4, 5, 6].map((dayIndex) => {
              const workday = dayIndex >= 1 && dayIndex <= 5;
              return workday
                ? {
                    dayIndex,
                    isWorkday: true,
                    startMinute: s.weekdays.start,
                    endMinute: s.weekdays.end,
                    breakStartMinute: s.weekdays.breakStart ?? null,
                    breakEndMinute: s.weekdays.breakEnd ?? null,
                    expectedMinutes: dayMinutes,
                  }
                : { dayIndex, isWorkday: false, expectedMinutes: 0 };
            }),
          },
        },
      });
    }
  }

  // Colaboradores ------------------------------------------------------------
  for (const [i, e] of EMPLOYEES.entries()) {
    const n = i + 1;
    const registration = `DEMO-${String(n).padStart(3, '0')}`;
    const cpf = cpfWithCheckDigits(String(n).padStart(9, '0'));
    const slug = e.name
      .replace(' (DEMO)', '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .split(' ');
    const employee = await prisma.employee.upsert({
      where: { companyId_registration: { companyId: company.id, registration } },
      update: {},
      create: {
        companyId: company.id,
        fullName: e.name,
        cpf,
        registration,
        email: `${slug[0]}.${slug[slug.length - 1]}@demo.wisetech.invalid`,
        phone: `9290000${String(n).padStart(4, '0')}`,
        positionId: positions[e.position],
        departmentId: departments[e.department],
        admissionDate: new Date(e.admission),
        externalDeviceId: String(1000 + n),
        administrativeNotes: 'Colaborador fictício — dados de demonstração.',
        isDemo: true,
      },
    });
    const hasAssignment = await prisma.scheduleAssignment.count({ where: { employeeId: employee.id } });
    if (!hasAssignment) {
      await prisma.scheduleAssignment.create({
        data: {
          companyId: company.id,
          employeeId: employee.id,
          scheduleId: scheduleIds[e.schedule],
          effectiveFrom: new Date(e.admission),
          reason: 'Vínculo inicial (seed de demonstração)',
        },
      });
    }
  }

  // Feriados -----------------------------------------------------------------
  for (const h of HOLIDAYS_2026) {
    await prisma.holiday.upsert({
      where: { companyId_date_name: { companyId: company.id, date: new Date(h.date), name: h.name } },
      update: {},
      create: { companyId: company.id, date: new Date(h.date), name: h.name, type: h.type, recurring: h.recurring },
    });
  }

  // Equipamento: cadastrado, porém NÃO configurado (modelo/conectividade desconhecidos)
  const deviceCount = await prisma.device.count({ where: { companyId: company.id } });
  if (!deviceCount) {
    await prisma.device.create({
      data: {
        companyId: company.id,
        name: 'Terminal de ponto — Recepção',
        manufacturer: 'Hikvision',
        model: null,
        connector: 'MANUAL_IMPORT',
        status: 'NOT_CONFIGURED',
        timezone: 'America/Manaus',
        lastError: 'Modelo e conectividade ainda não identificados. Integração pendente (ver docs/PENDENCIAS.md).',
      },
    });
  }

  // Marcações, ocorrências e banco de horas de DEMONSTRAÇÃO (últimos dias) -----
  await seedDemoActivity(prisma, company.id);

  // Notificação de boas-vindas ------------------------------------------------
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@wisetech.demo' } });
  const hasWelcome = await prisma.notification.count({ where: { userId: admin.id, type: 'WELCOME' } });
  if (!hasWelcome) {
    await prisma.notification.create({
      data: {
        companyId: company.id,
        userId: admin.id,
        type: 'WELCOME',
        severity: 'INFO',
        title: 'Ambiente de demonstração',
        message: 'Todos os dados deste ambiente são fictícios. O equipamento Hikvision ainda não está configurado.',
        link: '/equipamentos',
      },
    });
  }

  console.log(`✔ Empresa: ${company.name}`);
  console.log(`✔ Usuários: admin@wisetech.demo / rh@wisetech.demo (senha: ${process.env.SEED_DEFAULT_PASSWORD ? '[SEED_DEFAULT_PASSWORD]' : DEFAULT_PASSWORD})`);
  console.log(`✔ ${EMPLOYEES.length} colaboradores fictícios, ${SCHEDULES.length} jornadas, ${HOLIDAYS_2026.length} feriados`);
}

if (require.main === module) {
  main()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
