import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import type { UpdateCompanyDto, UpdateLaborRulesDto } from './dto/settings.dto';
import { getLaborRules, LABOR_RULES_KEY } from '../schedules/labor-rules';

/** Fusos do Brasil oferecidos por padrão; qualquer fuso IANA válido é aceito. */
export const BRAZIL_TIMEZONES = [
  'America/Manaus', 'America/Sao_Paulo', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Bahia',
  'America/Cuiaba', 'America/Campo_Grande', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Rio_Branco',
  'America/Noronha', 'America/Araguaina', 'America/Maceio', 'America/Santarem', 'America/Eirunepe',
];

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async get(actor: AuthUser) {
    const company = await this.prisma.company.findUniqueOrThrow({
      where: { id: actor.companyId },
      select: { id: true, name: true, legalName: true, cnpj: true, timezone: true, isDemo: true, updatedAt: true },
    });
    return {
      company,
      security: {
        accessTokenTtlSeconds: this.config.get('ACCESS_TOKEN_TTL_SECONDS'),
        refreshTokenTtlDays: this.config.get('REFRESH_TOKEN_TTL_DAYS'),
        sessionIdleTimeoutMinutes: this.config.get('SESSION_IDLE_TIMEOUT_MINUTES'),
        loginMaxAttempts: this.config.get('LOGIN_MAX_ATTEMPTS'),
        loginLockMinutes: this.config.get('LOGIN_LOCK_MINUTES'),
        passwordResetTtlMinutes: this.config.get('PASSWORD_RESET_TTL_MINUTES'),
        passwordHash: 'Argon2id',
      },
      timezones: BRAZIL_TIMEZONES,
      labor: await getLaborRules(this.prisma, actor.companyId),
    };
  }

  async updateCompany(actor: AuthUser, dto: UpdateCompanyDto, ctx: RequestContext) {
    if (dto.timezone && !isValidTimezone(dto.timezone)) throw new BadRequestException('Fuso horário inválido.');
    const before = await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } });
    const { justification, ...data } = dto;
    if (data.cnpj === '') (data as { cnpj?: string | null }).cnpj = null;
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.company.update({ where: { id: actor.companyId }, data });
      await this.audit.record(
        { companyId: actor.companyId, userId: actor.id, action: AuditAction.SETTINGS_CHANGE, entity: 'company', entityId: actor.companyId, before, after, justification, context: ctx },
        tx,
      );
      return after;
    });
  }

  async updateLaborRules(actor: AuthUser, dto: UpdateLaborRulesDto, ctx: RequestContext) {
    const before = await getLaborRules(this.prisma, actor.companyId);
    const { justification, ...changes } = dto;
    const after = { ...before, ...changes };
    await this.prisma.$transaction(async (tx) => {
      await tx.systemSetting.upsert({
        where: { companyId_key: { companyId: actor.companyId, key: LABOR_RULES_KEY } },
        create: { companyId: actor.companyId, key: LABOR_RULES_KEY, value: after, updatedById: actor.id },
        update: { value: after, updatedById: actor.id },
      });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.SETTINGS_CHANGE, entity: 'labor_rules', before, after, justification, context: ctx }, tx);
    });
    return after;
  }

  /** Política de retenção: valores padrão conservadores; dados legais de ponto e auditoria nunca são apagados aqui. */
  async retention(actor: AuthUser) {
    const s = await this.prisma.systemSetting.findUnique({ where: { companyId_key: { companyId: actor.companyId, key: RETENTION_KEY } } });
    return { ...DEFAULT_RETENTION, ...((s?.value as object) ?? {}) } as typeof DEFAULT_RETENTION;
  }

  async updateRetention(actor: AuthUser, dto: { loginAttemptsDays?: number; revokedSessionsDays?: number; justification?: string }, ctx: RequestContext) {
    const before = await this.retention(actor);
    const { justification, ...changes } = dto;
    const after = { ...before, ...changes };
    await this.prisma.systemSetting.upsert({
      where: { companyId_key: { companyId: actor.companyId, key: RETENTION_KEY } },
      create: { companyId: actor.companyId, key: RETENTION_KEY, value: after, updatedById: actor.id },
      update: { value: after, updatedById: actor.id },
    });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.SETTINGS_CHANGE, entity: 'retention', before, after, justification, context: ctx });
    return after;
  }

  /** Remove somente dados operacionais vencidos (tentativas de login, sessões encerradas, tokens usados/expirados). */
  async purge(actor: AuthUser, ctx: RequestContext) {
    const r = await this.retention(actor);
    const users = (await this.prisma.user.findMany({ where: { companyId: actor.companyId }, select: { id: true } })).map((u) => u.id);
    const day = 86_400_000;
    const [attempts, sessions, tokens] = await this.prisma.$transaction([
      this.prisma.loginAttempt.deleteMany({ where: { userId: { in: users }, createdAt: { lt: new Date(Date.now() - r.loginAttemptsDays * day) } } }),
      this.prisma.session.deleteMany({ where: { userId: { in: users }, OR: [{ revokedAt: { lt: new Date(Date.now() - r.revokedSessionsDays * day) } }, { expiresAt: { lt: new Date(Date.now() - r.revokedSessionsDays * day) } }] } }),
      this.prisma.passwordResetToken.deleteMany({ where: { userId: { in: users }, OR: [{ usedAt: { not: null } }, { expiresAt: { lt: new Date() } }] } }),
    ]);
    const result = { loginAttempts: attempts.count, sessions: sessions.count, resetTokens: tokens.count };
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: 'RETENTION_PURGE', entity: 'retention', after: result, context: ctx });
    return result;
  }
}

export const RETENTION_KEY = 'retention.policy';
export const DEFAULT_RETENTION = {
  loginAttemptsDays: 365,
  revokedSessionsDays: 90,
  note: 'Marcações, eventos originais, apurações, ocorrências, banco de horas e auditoria NÃO são removidos automaticamente: o prazo de guarda deve ser definido com o jurídico (ver docs/PENDENCIAS.md).',
};
