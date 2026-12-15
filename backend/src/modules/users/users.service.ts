import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { checkPasswordPolicy, hashPassword } from '../../common/security/password';
import { paginate, skipTake } from '../../common/http/pagination';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import type { AdminResetPasswordDto, CreateUserDto, UpdateUserDto, UsersQueryDto } from './dto/users.dto';

const userSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  mustChangePassword: true,
  lastLoginAt: true,
  lockedUntil: true,
  createdAt: true,
  updatedAt: true,
  deactivatedAt: true,
  role: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

/**
 * Gestão de usuários do sistema (administrador e RH).
 * Todas as consultas são filtradas por company_id (isolamento entre empresas).
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: AuthUser, q: UsersQueryDto) {
    const where: Prisma.UserWhereInput = {
      companyId: actor.companyId,
      ...(q.status ? { status: q.status } : {}),
      ...(q.roleCode ? { role: { code: q.roleCode } } : {}),
      ...(q.search
        ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { email: { contains: q.search, mode: 'insensitive' } }] }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({ where, select: userSelect, orderBy: [{ status: 'asc' }, { name: 'asc' }], ...skipTake(q.page, q.pageSize) }),
      this.prisma.user.count({ where }),
    ]);
    const now = new Date();
    return paginate(rows.map((u) => ({ ...u, locked: !!u.lockedUntil && u.lockedUntil > now })), total, q.page, q.pageSize);
  }

  async get(actor: AuthUser, id: string) {
    const user = await this.prisma.user.findFirst({ where: { id, companyId: actor.companyId }, select: userSelect });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    const activeSessions = await this.prisma.session.count({ where: { userId: id, revokedAt: null, expiresAt: { gt: new Date() } } });
    return { ...user, locked: !!user.lockedUntil && user.lockedUntil > new Date(), activeSessions };
  }

  async roles(actor: AuthUser) {
    const roles = await this.prisma.role.findMany({
      where: { companyId: actor.companyId },
      include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } },
      orderBy: { code: 'asc' },
    });
    return roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      users: r._count.users,
      permissions: r.permissions.map((p) => ({ code: p.permission.code, module: p.permission.module, description: p.permission.description })),
    }));
  }

  private async roleId(companyId: string, code: string) {
    const role = await this.prisma.role.findUnique({ where: { companyId_code: { companyId, code } } });
    if (!role) throw new BadRequestException('Perfil inválido.');
    return role.id;
  }

  private assertPolicy(password: string, email: string, name?: string) {
    const r = checkPasswordPolicy(password, { email, name });
    if (!r.valid) throw new BadRequestException({ message: r.errors.join(' '), code: 'WEAK_PASSWORD', details: r.errors });
  }

  async create(actor: AuthUser, dto: CreateUserDto, ctx: RequestContext) {
    this.assertPolicy(dto.password, dto.email, dto.name);
    const exists = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (exists) throw new ConflictException({ message: 'Já existe um usuário com este e-mail.', code: 'EMAIL_IN_USE' });
    const roleId = await this.roleId(actor.companyId, dto.roleCode);
    const passwordHash = await hashPassword(dto.password);
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { companyId: actor.companyId, roleId, name: dto.name, email: dto.email, passwordHash, mustChangePassword: true },
        select: userSelect,
      });
      await this.audit.record(
        { companyId: actor.companyId, userId: actor.id, action: AuditAction.CREATE, entity: 'user', entityId: user.id, after: user, context: ctx },
        tx,
      );
      return user;
    });
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto, ctx: RequestContext) {
    const current = await this.prisma.user.findFirst({ where: { id, companyId: actor.companyId }, select: userSelect });
    if (!current) throw new NotFoundException('Usuário não encontrado.');

    const changingRole = dto.roleCode && dto.roleCode !== current.role.code;
    const deactivating = dto.status === 'INACTIVE' && current.status !== 'INACTIVE';
    if (id === actor.id && (changingRole || deactivating)) {
      throw new BadRequestException({ message: 'Você não pode alterar o próprio perfil ou desativar a própria conta.', code: 'SELF_CHANGE' });
    }
    if (current.role.code === 'ADMIN' && (changingRole || deactivating)) {
      const admins = await this.prisma.user.count({ where: { companyId: actor.companyId, status: 'ACTIVE', role: { code: 'ADMIN' } } });
      if (admins <= 1) throw new BadRequestException({ message: 'É necessário manter ao menos um administrador ativo.', code: 'LAST_ADMIN' });
    }

    const data: Prisma.UserUpdateInput = {};
    if (dto.name) data.name = dto.name;
    if (changingRole) data.role = { connect: { id: await this.roleId(actor.companyId, dto.roleCode!) } };
    if (dto.status && dto.status !== current.status) {
      data.status = dto.status;
      data.deactivatedAt = dto.status === 'INACTIVE' ? new Date() : null;
      if (dto.status === 'ACTIVE') {
        data.failedLoginCount = 0;
        data.lockedUntil = null;
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id }, data, select: userSelect });
      if (deactivating || changingRole) {
        // Perfil alterado ou acesso desativado: encerra as sessões para aplicar imediatamente.
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: deactivating ? 'USER_DEACTIVATED' : 'ROLE_CHANGED' },
        });
      }
      const action = changingRole
        ? AuditAction.PERMISSION_CHANGE
        : deactivating
          ? AuditAction.DEACTIVATE
          : dto.status === 'ACTIVE' && current.status !== 'ACTIVE'
            ? AuditAction.REACTIVATE
            : AuditAction.UPDATE;
      await this.audit.record(
        {
          companyId: actor.companyId,
          userId: actor.id,
          action,
          entity: 'user',
          entityId: id,
          before: current,
          after: updated,
          justification: dto.justification,
          context: ctx,
        },
        tx,
      );
      return updated;
    });
  }

  async resetPassword(actor: AuthUser, id: string, dto: AdminResetPasswordDto, ctx: RequestContext) {
    const user = await this.prisma.user.findFirst({ where: { id, companyId: actor.companyId } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    this.assertPolicy(dto.password, user.email, user.name);
    const passwordHash = await hashPassword(dto.password);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { passwordHash, mustChangePassword: true, failedLoginCount: 0, lockedUntil: null, passwordChangedAt: new Date() },
      });
      await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'ADMIN_PASSWORD_RESET' } });
      await this.audit.record(
        { companyId: actor.companyId, userId: actor.id, action: AuditAction.PASSWORD_RESET, entity: 'user', entityId: id, after: { by: 'admin' }, context: ctx },
        tx,
      );
    });
    return { success: true };
  }

  async unlock(actor: AuthUser, id: string, ctx: RequestContext) {
    const user = await this.prisma.user.findFirst({ where: { id, companyId: actor.companyId } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    await this.prisma.user.update({ where: { id }, data: { failedLoginCount: 0, lockedUntil: null } });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.UPDATE, entity: 'user', entityId: id, after: { unlocked: true }, context: ctx });
    return { success: true };
  }

  async sessions(actor: AuthUser, id: string) {
    await this.ensure(actor, id);
    return this.prisma.session.findMany({
      where: { userId: id, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, lastUsedAt: true, expiresAt: true, ipAddress: true, userAgent: true },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  async revokeSessions(actor: AuthUser, id: string, ctx: RequestContext) {
    await this.ensure(actor, id);
    const r = await this.prisma.session.updateMany({
      where: { userId: id, revokedAt: null, ...(id === actor.id ? { NOT: { id: actor.sessionId } } : {}) },
      data: { revokedAt: new Date(), revokedReason: 'ADMIN_REVOKED' },
    });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.SESSION_REVOKED, entity: 'user', entityId: id, after: { count: r.count }, context: ctx });
    return { revoked: r.count };
  }

  async loginHistory(actor: AuthUser, id: string) {
    await this.ensure(actor, id);
    return this.prisma.loginAttempt.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, success: true, reason: true, ipAddress: true, userAgent: true, createdAt: true },
    });
  }

  private async ensure(actor: AuthUser, id: string) {
    const exists = await this.prisma.user.count({ where: { id, companyId: actor.companyId } });
    if (!exists) throw new NotFoundException('Usuário não encontrado.');
  }
}
