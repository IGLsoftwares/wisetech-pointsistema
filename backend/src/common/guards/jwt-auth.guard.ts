import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { ALLOW_PENDING_PASSWORD_KEY, IS_PUBLIC_KEY } from '../decorators';
import type { AuthUser } from '../types/auth-user';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  cid: string;
}

export const JWT_ISSUER = 'wisetech-point';
export const JWT_AUDIENCE = 'wisetech-point-api';

/**
 * Autenticação global. Além de validar o JWT de acesso, confere a sessão no banco
 * a cada requisição — encerrar uma sessão ou desativar um usuário tem efeito imediato.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Autenticação necessária.');

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(header.slice(7), {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException({ message: 'Sessão expirada ou inválida.', code: 'TOKEN_INVALID' });
    }

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      include: { user: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    });
    const now = new Date();
    const idleMs = this.config.get<number>('SESSION_IDLE_TIMEOUT_MINUTES', 120) * 60_000;
    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt ||
      session.expiresAt <= now ||
      now.getTime() - session.lastUsedAt.getTime() > idleMs ||
      session.user.status !== 'ACTIVE' ||
      session.user.companyId !== payload.cid
    ) {
      throw new UnauthorizedException({ message: 'Sessão encerrada. Entre novamente.', code: 'SESSION_INVALID' });
    }

    // Atualiza a última atividade no máximo uma vez por minuto (controle de inatividade).
    if (now.getTime() - session.lastUsedAt.getTime() > 60_000) {
      await this.prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: now } });
    }

    const user = session.user;
    req.user = {
      id: user.id,
      companyId: user.companyId,
      sessionId: session.id,
      name: user.name,
      email: user.email,
      roleCode: user.role.code,
      permissions: user.role.permissions.map((rp) => rp.permission.code),
      mustChangePassword: user.mustChangePassword,
    };

    if (user.mustChangePassword && !this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_PASSWORD_KEY, targets)) {
      throw new ForbiddenException({ message: 'Altere sua senha para continuar.', code: 'PASSWORD_CHANGE_REQUIRED' });
    }
    return true;
  }
}
