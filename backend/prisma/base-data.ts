/** Dados-base compartilhados pelo seed de demonstração e pela inicialização de produção. */
import type { PrismaClient } from '../src/generated/prisma/client';
import { DEFAULT_LABOR_RULES, LABOR_RULES_KEY } from '../src/modules/schedules/labor-rules';
import { DEFAULT_ROLES, PERMISSION_DESCRIPTIONS, type PermissionCode } from '../src/common/security/permissions.catalog';

export const SYSTEM_DEPARTMENTS = ['Jurídico', 'Administrativo', 'Financeiro', 'Atendimento', 'Recursos Humanos'];
export const SYSTEM_POSITIONS = [
  'Advogado',
  'Advogado associado',
  'Estagiário de Direito',
  'Assistente jurídico',
  'Secretário',
  'Auxiliar administrativo',
  'Recepcionista',
  'Outros',
];

export async function ensurePermissions(prisma: PrismaClient) {
  for (const [code, meta] of Object.entries(PERMISSION_DESCRIPTIONS)) {
    await prisma.permission.upsert({
      where: { code },
      update: { module: meta.module, description: meta.description },
      create: { code, module: meta.module, description: meta.description },
    });
  }
}

/** Perfis (com permissões), departamentos e cargos padrão da empresa. Idempotente. */
export async function ensureCompanyBaseData(prisma: PrismaClient, companyId: string) {
  const permissionIds = new Map((await prisma.permission.findMany()).map((p) => [p.code, p.id]));
  const roleIds: Record<string, string> = {};
  for (const [code, def] of Object.entries(DEFAULT_ROLES)) {
    const role = await prisma.role.upsert({
      where: { companyId_code: { companyId, code } },
      update: { name: def.name, description: def.description },
      create: { companyId, code, name: def.name, description: def.description, isSystem: true },
    });
    roleIds[code] = role.id;
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: def.permissions.map((p: PermissionCode) => ({ roleId: role.id, permissionId: permissionIds.get(p)! })),
    });
  }
  const departments: Record<string, string> = {};
  for (const name of SYSTEM_DEPARTMENTS) {
    const d = await prisma.department.upsert({ where: { companyId_name: { companyId, name } }, update: {}, create: { companyId, name, isSystem: true } });
    departments[name] = d.id;
  }
  const positions: Record<string, string> = {};
  for (const name of SYSTEM_POSITIONS) {
    const p = await prisma.position.upsert({ where: { companyId_name: { companyId, name } }, update: {}, create: { companyId, name, isSystem: true } });
    positions[name] = p.id;
  }
  await prisma.systemSetting.upsert({
    where: { companyId_key: { companyId, key: LABOR_RULES_KEY } },
    update: {},
    create: { companyId, key: LABOR_RULES_KEY, value: { ...DEFAULT_LABOR_RULES } },
  });
  return { roleIds, departments, positions };
}
