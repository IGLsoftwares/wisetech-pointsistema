import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY, PERMISSIONS_KEY } from '../decorators';
import { PermissionsGuard } from './permissions.guard';

function ctx(permissions: string[] | undefined): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user: permissions ? { permissions } : undefined }) }),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  const reflector = new Reflector();
  const guard = new PermissionsGuard(reflector);
  const meta = (values: Record<string, unknown>) =>
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => values[key as string] as never);

  afterEach(() => jest.restoreAllMocks());

  it('permite rotas sem permissão exigida', () => {
    meta({});
    expect(guard.canActivate(ctx(['x']))).toBe(true);
  });

  it('permite quando o usuário possui todas as permissões', () => {
    meta({ [PERMISSIONS_KEY]: ['users.read', 'users.manage'] });
    expect(guard.canActivate(ctx(['users.read', 'users.manage', 'audit.read']))).toBe(true);
  });

  it('bloqueia quando falta alguma permissão', () => {
    meta({ [PERMISSIONS_KEY]: ['users.manage'] });
    expect(() => guard.canActivate(ctx(['users.read']))).toThrow(ForbiddenException);
  });

  it('bloqueia quando não há usuário autenticado', () => {
    meta({ [PERMISSIONS_KEY]: ['users.read'] });
    expect(() => guard.canActivate(ctx(undefined))).toThrow(ForbiddenException);
  });

  it('ignora rotas públicas', () => {
    meta({ [IS_PUBLIC_KEY]: true, [PERMISSIONS_KEY]: ['users.manage'] });
    expect(guard.canActivate(ctx([]))).toBe(true);
  });
});
