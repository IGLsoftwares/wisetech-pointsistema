import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { RequestContext } from '../../common/types/auth-user';
import { paginate, skipTake } from '../../common/http/pagination';
import type { AuditQueryDto } from './dto/audit-query.dto';

/** Ações auditadas. Mantidas como constantes para uso consistente entre módulos. */
export const AuditAction = {
  LOGIN: 'LOGIN',
  LOGIN_FAILED: 'LOGIN_FAILED',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  LOGOUT: 'LOGOUT',
  SESSION_REVOKED: 'SESSION_REVOKED',
  SESSION_REUSE_DETECTED: 'SESSION_REUSE_DETECTED',
  PASSWORD_RESET_REQUESTED: 'PASSWORD_RESET_REQUESTED',
  PASSWORD_RESET: 'PASSWORD_RESET',
  PASSWORD_CHANGED: 'PASSWORD_CHANGED',
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DEACTIVATE: 'DEACTIVATE',
  REACTIVATE: 'REACTIVATE',
  PERMISSION_CHANGE: 'PERMISSION_CHANGE',
  SETTINGS_CHANGE: 'SETTINGS_CHANGE',
  ATTENDANCE_ADJUSTMENT: 'ATTENDANCE_ADJUSTMENT',
  JUSTIFICATION: 'JUSTIFICATION',
  APPROVE: 'APPROVE',
  REJECT: 'REJECT',
  IMPORT: 'IMPORT',
  EXPORT: 'EXPORT',
  SCHEDULE_CHANGE: 'SCHEDULE_CHANGE',
} as const;

export interface AuditEntry {
  companyId?: string | null;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  justification?: string | null;
  context?: RequestContext;
}

const SENSITIVE_KEYS = new Set([
  'passwordHash', 'password', 'refreshTokenHash', 'previousTokenHash', 'tokenHash', 'credentialsEncrypted', 'secret',
]);

/** Remove campos sensíveis e converte para JSON seguro antes de persistir. */
export function sanitizeForAudit(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  const json = JSON.parse(
    JSON.stringify(value, (key, v) => (SENSITIVE_KEYS.has(key) ? '[PROTEGIDO]' : typeof v === 'bigint' ? v.toString() : v)),
  );
  return json as Prisma.InputJsonValue;
}

type Db = PrismaService | Prisma.TransactionClient;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Registra uma entrada na trilha (aceita um cliente de transação para gravar atomicamente). */
  async record(entry: AuditEntry, db: Db = this.prisma): Promise<void> {
    await db.auditLog.create({
      data: {
        companyId: entry.companyId ?? null,
        userId: entry.userId ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        before: sanitizeForAudit(entry.before),
        after: sanitizeForAudit(entry.after),
        justification: entry.justification ?? null,
        ipAddress: entry.context?.ip ?? null,
        userAgent: entry.context?.userAgent ?? null,
      },
    });
  }

  async list(companyId: string, q: AuditQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      companyId,
      ...(q.action ? { action: q.action } : {}),
      ...(q.entity ? { entity: q.entity } : {}),
      ...(q.entityId ? { entityId: q.entityId } : {}),
      ...(q.userId ? { userId: q.userId } : {}),
      ...(q.from || q.to
        ? { createdAt: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { id: true, name: true, email: true } } },
        ...skipTake(q.page, q.pageSize),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.pageSize);
  }

  async facets(companyId: string) {
    const [actions, entities] = await Promise.all([
      this.prisma.auditLog.findMany({ where: { companyId }, distinct: ['action'], select: { action: true }, orderBy: { action: 'asc' } }),
      this.prisma.auditLog.findMany({ where: { companyId }, distinct: ['entity'], select: { entity: true }, orderBy: { entity: 'asc' } }),
    ]);
    return { actions: actions.map((a) => a.action), entities: entities.map((e) => e.entity) };
  }
}
