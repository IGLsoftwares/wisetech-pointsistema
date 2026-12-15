import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { generateToken, sha256 } from '../../common/security/crypto.util';
import { checkPasswordPolicy, hashPassword, needsRehash, verifyPassword } from '../../common/security/password';
import { AccessTokenPayload, JWT_AUDIENCE, JWT_ISSUER } from '../../common/guards/jwt-auth.guard';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';

/** Janela em que a reapresentação do token anterior é tratada como corrida entre abas, não como roubo. */
const ROTATION_GRACE_MS = 30_000;
/** Quantidade de tokens substituídos mantidos por sessão para detecção de reutilização. */
const MAX_RETIRED_TOKENS = 50;
const GENERIC_LOGIN_ERROR = 'E-mail ou senha inválidos.';

export interface IssuedSession {
  accessToken: string;
  expiresIn: number;
  /** Ausente quando o cookie atual deve ser mantido (corrida entre abas). */
  refreshToken?: string;
  refreshExpiresAt: Date;
  user: Awaited<ReturnType<AuthService['getProfile']>>;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  // ---------------------------------------------------------------------------
  // Login
  // ---------------------------------------------------------------------------
  async login(emailRaw: string, password: string, ctx: RequestContext): Promise<IssuedSession> {
    const email = emailRaw.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const now = new Date();

    if (!user) {
      // Mantém tempo de resposta semelhante ao de um usuário existente (evita enumeração).
      this.dummyHash ??= hashPassword(generateToken(16));
      await verifyPassword(await this.dummyHash, password);
      await this.recordAttempt(email, null, false, 'USER_NOT_FOUND', ctx);
      throw new UnauthorizedException({ message: GENERIC_LOGIN_ERROR, code: 'INVALID_CREDENTIALS' });
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      await this.recordAttempt(email, user.id, false, 'LOCKED', ctx);
      const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
      throw new HttpException(
        {
          message: `Acesso temporariamente bloqueado por excesso de tentativas. Tente novamente em ${minutes} minuto(s) ou redefina sua senha.`,
          code: 'ACCOUNT_LOCKED',
        },
        HttpStatus.LOCKED,
      );
    }

    const passwordOk = await verifyPassword(user.passwordHash, password);
    if (!passwordOk || user.status !== 'ACTIVE') {
      if (!passwordOk) await this.registerFailure(user.id, user.companyId, email, ctx);
      else await this.recordAttempt(email, user.id, false, 'USER_INACTIVE', ctx);
      throw new UnauthorizedException({ message: GENERIC_LOGIN_ERROR, code: 'INVALID_CREDENTIALS' });
    }

    const data: { failedLoginCount: number; lockedUntil: null; lastLoginAt: Date; passwordHash?: string } = {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: now,
    };
    if (needsRehash(user.passwordHash)) data.passwordHash = await hashPassword(password);
    await this.prisma.user.update({ where: { id: user.id }, data });

    const issued = await this.createSession(user.id, user.companyId, ctx);
    await this.recordAttempt(email, user.id, true, null, ctx);
    await this.audit.record({
      companyId: user.companyId,
      userId: user.id,
      action: AuditAction.LOGIN,
      entity: 'session',
      entityId: issued.sessionId,
      context: ctx,
    });
    return { ...issued.tokens, user: await this.getProfile(user.id) };
  }

  private async registerFailure(userId: string, companyId: string, email: string, ctx: RequestContext) {
    const max = this.config.get<number>('LOGIN_MAX_ATTEMPTS', 5);
    const lockMinutes = this.config.get<number>('LOGIN_LOCK_MINUTES', 15);
    // Incremento atômico para evitar condição de corrida entre requisições simultâneas.
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });
    await this.recordAttempt(email, userId, false, 'INVALID_PASSWORD', ctx);
    if (updated.failedLoginCount >= max) {
      const lockedUntil = new Date(Date.now() + lockMinutes * 60_000);
      await this.prisma.user.update({ where: { id: userId }, data: { lockedUntil, failedLoginCount: 0 } });
      await this.audit.record({
        companyId,
        userId,
        action: AuditAction.ACCOUNT_LOCKED,
        entity: 'user',
        entityId: userId,
        after: { lockedUntil, attempts: updated.failedLoginCount },
        context: ctx,
      });
    }
  }

  private recordAttempt(email: string, userId: string | null, success: boolean, reason: string | null, ctx: RequestContext) {
    return this.prisma.loginAttempt.create({
      data: { email: email.slice(0, 200), userId, success, reason, ipAddress: ctx.ip, userAgent: ctx.userAgent },
    });
  }

  // ---------------------------------------------------------------------------
  // Sessões e tokens
  // ---------------------------------------------------------------------------
  private async createSession(userId: string, companyId: string, ctx: RequestContext) {
    const refreshToken = generateToken();
    const refreshExpiresAt = new Date(Date.now() + this.config.get<number>('REFRESH_TOKEN_TTL_DAYS', 7) * 86_400_000);
    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash: sha256(refreshToken),
        expiresAt: refreshExpiresAt,
        ipAddress: ctx.ip,
        userAgent: ctx.userAgent,
      },
    });
    const accessToken = await this.signAccess({ sub: userId, sid: session.id, cid: companyId });
    return {
      sessionId: session.id,
      tokens: { accessToken, expiresIn: this.accessTtl(), refreshToken, refreshExpiresAt },
    };
  }

  private accessTtl(): number {
    return this.config.get<number>('ACCESS_TOKEN_TTL_SECONDS', 900);
  }

  private signAccess(payload: AccessTokenPayload): Promise<string> {
    return this.jwt.signAsync(payload, { expiresIn: this.accessTtl(), issuer: JWT_ISSUER, audience: JWT_AUDIENCE });
  }

  /**
   * Renova a sessão com rotação do refresh token e detecção de reutilização.
   *
   *  - token atual ............................ rotaciona (novo cookie);
   *  - token imediatamente anterior, até 30 s .. corrida entre abas: emite só um novo
   *                                               token de acesso (cookie inalterado);
   *  - token imediatamente anterior, após 30 s . resposta anterior perdida (ex.: página
   *                                               recarregada durante a renovação):
   *                                               rotaciona novamente; o sucessor nunca
   *                                               usado é aposentado;
   *  - token aposentado mais antigo ............ reutilização (possível roubo): a sessão
   *                                               é encerrada e o evento é auditado.
   */
  async refresh(refreshToken: string | undefined, ctx: RequestContext): Promise<IssuedSession> {
    if (!refreshToken) throw new UnauthorizedException({ message: 'Sessão não encontrada.', code: 'NO_SESSION' });
    const hash = sha256(refreshToken);
    const now = new Date();

    const session = await this.prisma.session.findFirst({
      where: { OR: [{ refreshTokenHash: hash }, { previousTokenHash: hash }, { retiredTokenHashes: { has: hash } }] },
      include: { user: true },
    });
    if (!session) throw new UnauthorizedException({ message: 'Sessão inválida. Entre novamente.', code: 'SESSION_INVALID' });

    const isCurrent = session.refreshTokenHash === hash;
    const isPrevious = !isCurrent && session.previousTokenHash === hash;

    if (!isCurrent && !isPrevious) {
      if (!session.revokedAt) {
        await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: now, revokedReason: 'TOKEN_REUSE' } });
        await this.audit.record({
          companyId: session.user.companyId,
          userId: session.userId,
          action: AuditAction.SESSION_REUSE_DETECTED,
          entity: 'session',
          entityId: session.id,
          context: ctx,
        });
        this.logger.warn({ sessionId: session.id }, 'Reutilização de refresh token detectada; sessão encerrada');
      }
      throw new UnauthorizedException({ message: 'Sessão encerrada por segurança. Entre novamente.', code: 'SESSION_INVALID' });
    }

    const idleMs = this.config.get<number>('SESSION_IDLE_TIMEOUT_MINUTES', 120) * 60_000;
    if (session.revokedAt || session.expiresAt <= now || session.user.status !== 'ACTIVE') {
      throw new UnauthorizedException({ message: 'Sessão encerrada. Entre novamente.', code: 'SESSION_INVALID' });
    }
    if (now.getTime() - session.lastUsedAt.getTime() > idleMs) {
      await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: now, revokedReason: 'IDLE_TIMEOUT' } });
      throw new UnauthorizedException({ message: 'Sessão expirada por inatividade.', code: 'SESSION_IDLE' });
    }

    const base = { expiresIn: this.accessTtl(), refreshExpiresAt: session.expiresAt };
    const sign = () => this.signAccess({ sub: session.userId, sid: session.id, cid: session.user.companyId });

    if (isPrevious && session.rotatedAt && now.getTime() - session.rotatedAt.getTime() <= ROTATION_GRACE_MS) {
      // Corrida entre abas: o cookie já foi atualizado pela outra requisição.
      await this.prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: now } });
      return { ...base, accessToken: await sign(), refreshToken: undefined, user: await this.getProfile(session.userId) };
    }

    const newToken = generateToken();
    const retired = isCurrent
      ? [session.previousTokenHash, ...session.retiredTokenHashes] // o anterior passa a ser aposentado
      : [session.refreshTokenHash, ...session.retiredTokenHashes]; // sucessor nunca utilizado
    // Atualização condicional: evita que duas renovações simultâneas rotacionem a partir do mesmo estado.
    const rotated = await this.prisma.session.updateMany({
      where: { id: session.id, refreshTokenHash: session.refreshTokenHash, revokedAt: null },
      data: {
        refreshTokenHash: sha256(newToken),
        previousTokenHash: isCurrent ? hash : session.previousTokenHash,
        retiredTokenHashes: retired.filter((h): h is string => !!h).slice(0, MAX_RETIRED_TOKENS),
        rotatedAt: now,
        lastUsedAt: now,
        ipAddress: ctx.ip ?? session.ipAddress,
        userAgent: ctx.userAgent ?? session.userAgent,
      },
    });
    if (rotated.count !== 1) {
      throw new UnauthorizedException({ message: 'Renovação concorrente. Tente novamente.', code: 'REFRESH_RACE' });
    }
    return { ...base, accessToken: await sign(), refreshToken: newToken, user: await this.getProfile(session.userId) };
  }

  async logout(user: AuthUser, ctx: RequestContext): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: user.sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'LOGOUT' },
    });
    await this.audit.record({
      companyId: user.companyId,
      userId: user.id,
      action: AuditAction.LOGOUT,
      entity: 'session',
      entityId: user.sessionId,
      context: ctx,
    });
  }

  async listSessions(user: AuthUser) {
    const sessions = await this.prisma.session.findMany({
      where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      select: { id: true, createdAt: true, lastUsedAt: true, expiresAt: true, ipAddress: true, userAgent: true },
    });
    return sessions.map((s) => ({ ...s, current: s.id === user.sessionId }));
  }

  async revokeSession(user: AuthUser, sessionId: string, ctx: RequestContext) {
    const session = await this.prisma.session.findFirst({ where: { id: sessionId, userId: user.id } });
    if (!session) throw new NotFoundException('Sessão não encontrada.');
    if (!session.revokedAt) {
      await this.prisma.session.update({ where: { id: sessionId }, data: { revokedAt: new Date(), revokedReason: 'USER_REVOKED' } });
      await this.audit.record({
        companyId: user.companyId,
        userId: user.id,
        action: AuditAction.SESSION_REVOKED,
        entity: 'session',
        entityId: sessionId,
        context: ctx,
      });
    }
    return { revoked: true, current: sessionId === user.sessionId };
  }

  async revokeOtherSessions(user: AuthUser, ctx: RequestContext) {
    const r = await this.prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null, NOT: { id: user.sessionId } },
      data: { revokedAt: new Date(), revokedReason: 'USER_REVOKED_OTHERS' },
    });
    await this.audit.record({
      companyId: user.companyId,
      userId: user.id,
      action: AuditAction.SESSION_REVOKED,
      entity: 'session',
      after: { scope: 'others', count: r.count },
      context: ctx,
    });
    return { revoked: r.count };
  }

  // ---------------------------------------------------------------------------
  // Perfil
  // ---------------------------------------------------------------------------
  async getProfile(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        company: { select: { id: true, name: true, timezone: true, isDemo: true } },
      },
    });
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      mustChangePassword: user.mustChangePassword,
      lastLoginAt: user.lastLoginAt,
      role: { code: user.role.code, name: user.role.name },
      permissions: user.role.permissions.map((p) => p.permission.code).sort(),
      company: user.company,
    };
  }

  // ---------------------------------------------------------------------------
  // Recuperação e troca de senha
  // ---------------------------------------------------------------------------
  async forgotPassword(emailRaw: string, ctx: RequestContext): Promise<void> {
    const email = emailRaw.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') {
      this.logger.debug('Solicitação de recuperação para e-mail inexistente ou inativo');
      return; // resposta idêntica — não revela se o e-mail existe
    }
    const token = generateToken(32);
    const ttl = this.config.get<number>('PASSWORD_RESET_TTL_MINUTES', 30);
    await this.prisma.$transaction([
      // Invalida tokens anteriores ainda não utilizados.
      this.prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttl * 60_000), requestedIp: ctx.ip },
      }),
    ]);
    const link = `${this.config.get('APP_PUBLIC_URL')}/redefinir-senha?token=${encodeURIComponent(token)}`;
    await this.mail.send({
      to: user.email,
      subject: 'WiseTech Point — redefinição de senha',
      text: `Olá, ${user.name}.\n\nRecebemos uma solicitação para redefinir sua senha no WiseTech Point.\nAcesse o link abaixo em até ${ttl} minutos:\n\n${link}\n\nSe você não fez esta solicitação, ignore este e-mail.\n\nWiseTech`,
      html: `<p>Olá, ${escapeHtml(user.name)}.</p><p>Recebemos uma solicitação para redefinir sua senha no <strong>WiseTech Point</strong>.</p><p><a href="${link}">Redefinir senha</a> (válido por ${ttl} minutos)</p><p>Se você não fez esta solicitação, ignore este e-mail.</p><p>WiseTech</p>`,
    });
    await this.audit.record({
      companyId: user.companyId,
      userId: user.id,
      action: AuditAction.PASSWORD_RESET_REQUESTED,
      entity: 'user',
      entityId: user.id,
      context: ctx,
    });
  }

  async resetPassword(token: string, newPassword: string, ctx: RequestContext): Promise<void> {
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
    if (!record || record.usedAt || record.expiresAt <= new Date() || record.user.status !== 'ACTIVE') {
      throw new BadRequestException({ message: 'Link de redefinição inválido ou expirado. Solicite um novo.', code: 'RESET_TOKEN_INVALID' });
    }
    this.assertPolicy(newPassword, record.user.email);
    const passwordHash = await hashPassword(newPassword);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: now } });
      if (consumed.count !== 1) throw new BadRequestException({ message: 'Link já utilizado.', code: 'RESET_TOKEN_INVALID' });
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, passwordChangedAt: now, mustChangePassword: false, failedLoginCount: 0, lockedUntil: null },
      });
      await tx.session.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: now, revokedReason: 'PASSWORD_RESET' } });
      await this.audit.record(
        { companyId: record.user.companyId, userId: record.userId, action: AuditAction.PASSWORD_RESET, entity: 'user', entityId: record.userId, context: ctx },
        tx,
      );
    });
  }

  async changePassword(user: AuthUser, currentPassword: string, newPassword: string, ctx: RequestContext) {
    const db = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await verifyPassword(db.passwordHash, currentPassword))) {
      throw new ForbiddenException({ message: 'Senha atual incorreta.', code: 'INVALID_CURRENT_PASSWORD' });
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException({ message: 'A nova senha deve ser diferente da atual.', code: 'PASSWORD_REUSED' });
    }
    this.assertPolicy(newPassword, db.email, db.name);
    const passwordHash = await hashPassword(newPassword);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash, passwordChangedAt: now, mustChangePassword: false } });
      // Mantém somente a sessão atual.
      await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null, NOT: { id: user.sessionId } },
        data: { revokedAt: now, revokedReason: 'PASSWORD_CHANGED' },
      });
      await this.audit.record(
        { companyId: user.companyId, userId: user.id, action: AuditAction.PASSWORD_CHANGED, entity: 'user', entityId: user.id, context: ctx },
        tx,
      );
    });
    return this.getProfile(user.id);
  }

  assertPolicy(password: string, email?: string, name?: string) {
    const result = checkPasswordPolicy(password, { email, name });
    if (!result.valid) {
      throw new BadRequestException({ message: result.errors.join(' '), code: 'WEAK_PASSWORD', details: result.errors });
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
