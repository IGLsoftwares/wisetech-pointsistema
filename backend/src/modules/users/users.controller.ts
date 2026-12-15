import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { AdminResetPasswordDto, CreateUserDto, UpdateUserDto, UsersQueryDto } from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Usuários')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.USERS_READ)
  @ApiOperation({ summary: 'Listar usuários (pesquisa, filtros e paginação)' })
  list(@CurrentUser() actor: AuthUser, @Query() q: UsersQueryDto) {
    return this.users.list(actor, q);
  }

  @Get('roles')
  @RequirePermissions(PERMISSIONS.USERS_READ)
  @ApiOperation({ summary: 'Perfis e suas permissões' })
  roles(@CurrentUser() actor: AuthUser) {
    return this.users.roles(actor);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.USERS_READ)
  @ApiOperation({ summary: 'Consultar usuário' })
  get(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(actor, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Criar usuário (troca de senha obrigatória no primeiro acesso)' })
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateUserDto, @ReqContext() ctx: RequestContext) {
    return this.users.create(actor, dto, ctx);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Editar nome, perfil ou situação (desativação lógica)' })
  update(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @ReqContext() ctx: RequestContext) {
    return this.users.update(actor, id, dto, ctx);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Definir senha temporária para o usuário' })
  resetPassword(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminResetPasswordDto, @ReqContext() ctx: RequestContext) {
    return this.users.resetPassword(actor, id, dto, ctx);
  }

  @Post(':id/unlock')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Desbloquear usuário bloqueado por tentativas excessivas' })
  unlock(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqContext() ctx: RequestContext) {
    return this.users.unlock(actor, id, ctx);
  }

  @Get(':id/sessions')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Sessões ativas do usuário' })
  sessions(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.sessions(actor, id);
  }

  @Delete(':id/sessions')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Encerrar todas as sessões do usuário' })
  revokeSessions(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqContext() ctx: RequestContext) {
    return this.users.revokeSessions(actor, id, ctx);
  }

  @Get(':id/login-history')
  @RequirePermissions(PERMISSIONS.USERS_MANAGE)
  @ApiOperation({ summary: 'Histórico de tentativas de login' })
  loginHistory(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.loginHistory(actor, id);
  }
}
