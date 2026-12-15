import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthUser, RequestContext } from '../types/auth-user';
import type { PermissionCode } from '../security/permissions.catalog';

export const IS_PUBLIC_KEY = 'wtp:isPublic';
export const PERMISSIONS_KEY = 'wtp:permissions';
export const ALLOW_PENDING_PASSWORD_KEY = 'wtp:allowPendingPassword';

/** Rota acessível sem autenticação. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Exige TODAS as permissões informadas (verificado no back-end). */
export const RequirePermissions = (...permissions: PermissionCode[]) => SetMetadata(PERMISSIONS_KEY, permissions);

/** Rota permitida mesmo quando o usuário precisa trocar a senha. */
export const AllowPendingPasswordChange = () => SetMetadata(ALLOW_PENDING_PASSWORD_KEY, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest<Request & { user: AuthUser }>().user;
});

export const ReqContext = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestContext => {
  const req = ctx.switchToHttp().getRequest<Request>();
  const ua = req.headers['user-agent'];
  return { ip: req.ip, userAgent: typeof ua === 'string' ? ua.slice(0, 400) : undefined };
});
