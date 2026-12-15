/**
 * Inicialização de PRODUÇÃO: cria a empresa, permissões, perfis, departamentos e
 * cargos padrão e o primeiro administrador — sem nenhum dado de demonstração.
 *
 * Variáveis obrigatórias:
 *   BOOTSTRAP_COMPANY_NAME, BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD
 * Opcionais: BOOTSTRAP_COMPANY_LEGAL_NAME, BOOTSTRAP_COMPANY_CNPJ, BOOTSTRAP_TIMEZONE (padrão America/Manaus)
 *
 * O administrador deverá trocar a senha no primeiro acesso. Recusa executar se o
 * e-mail já existir (não altera dados existentes).
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { checkPasswordPolicy, hashPassword } from '../src/common/security/password';
import { ensureCompanyBaseData, ensurePermissions } from './base-data';

async function main() {
  const required = ['BOOTSTRAP_COMPANY_NAME', 'BOOTSTRAP_ADMIN_NAME', 'BOOTSTRAP_ADMIN_EMAIL', 'BOOTSTRAP_ADMIN_PASSWORD'];
  const missing = required.filter((k) => !process.env[k]?.trim());
  if (missing.length) throw new Error(`Variáveis ausentes: ${missing.join(', ')}`);

  const email = process.env.BOOTSTRAP_ADMIN_EMAIL!.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD!;
  const policy = checkPasswordPolicy(password, { email });
  if (!policy.valid) throw new Error(`Senha inicial fraca: ${policy.errors.join(' ')}`);
  const tz = process.env.BOOTSTRAP_TIMEZONE?.trim() || 'America/Manaus';
  new Intl.DateTimeFormat('pt-BR', { timeZone: tz }); // lança erro para fuso inválido
  const cnpj = process.env.BOOTSTRAP_COMPANY_CNPJ?.replace(/\D/g, '') || null;
  if (cnpj && cnpj.length !== 14) throw new Error('BOOTSTRAP_COMPANY_CNPJ deve ter 14 dígitos.');

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    if (await prisma.user.findUnique({ where: { email } })) {
      throw new Error(`Já existe um usuário com o e-mail ${email}. Nada foi alterado.`);
    }
    await ensurePermissions(prisma);
    const passwordHash = await hashPassword(password);
    await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: { name: process.env.BOOTSTRAP_COMPANY_NAME!.trim(), legalName: process.env.BOOTSTRAP_COMPANY_LEGAL_NAME?.trim() || null, cnpj, timezone: tz },
      });
      const { roleIds } = await ensureCompanyBaseData(tx as unknown as PrismaClient, company.id);
      const admin = await tx.user.create({
        data: { companyId: company.id, roleId: roleIds.ADMIN, name: process.env.BOOTSTRAP_ADMIN_NAME!.trim(), email, passwordHash, mustChangePassword: true },
      });
      await tx.auditLog.create({
        data: { companyId: company.id, userId: admin.id, action: 'CREATE', entity: 'company', entityId: company.id, after: { name: company.name, timezone: tz, via: 'bootstrap' } },
      });
      console.log(`✔ Empresa "${company.name}" criada (fuso ${tz}).`);
      console.log(`✔ Administrador ${email} criado — troca de senha obrigatória no primeiro acesso.`);
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(`✖ ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
