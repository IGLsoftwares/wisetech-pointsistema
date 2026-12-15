import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AllowPendingPasswordChange, CurrentUser, Public, ReqContext } from '../../common/decorators';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { AuthService, IssuedSession } from './auth.service';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, ResetPasswordDto } from './dto/auth.dto';

export const REFRESH_COOKIE = 'wtp_rt';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

const loginLimit = () => Number(process.env.THROTTLE_LOGIN_PER_MINUTE ?? 10);

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  /** O refresh token trafega apenas em cookie httpOnly, SameSite=Strict, restrito ao caminho de autenticação. */
  private setRefreshCookie(res: Response, session: IssuedSession) {
    if (!session.refreshToken) return;
    res.cookie(REFRESH_COOKIE, session.refreshToken, {
      httpOnly: true,
      secure: this.config.get<boolean>('COOKIE_SECURE', true),
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
      expires: session.refreshExpiresAt,
    });
  }

  private clearRefreshCookie(res: Response) {
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      secure: this.config.get<boolean>('COOKIE_SECURE', true),
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
    });
  }

  private publicSession(s: IssuedSession) {
    return { accessToken: s.accessToken, expiresIn: s.expiresIn, user: s.user };
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: loginLimit(), ttl: 60_000 } })
  @ApiOperation({ summary: 'Entrar com e-mail e senha' })
  async login(@Body() dto: LoginDto, @ReqContext() ctx: RequestContext, @Res({ passthrough: true }) res: Response) {
    const session = await this.auth.login(dto.email, dto.password, ctx);
    this.setRefreshCookie(res, session);
    return this.publicSession(session);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Renovar o token de acesso (rotação do refresh token em cookie httpOnly)' })
  async refresh(@Req() req: Request, @ReqContext() ctx: RequestContext, @Res({ passthrough: true }) res: Response) {
    try {
      const session = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], ctx);
      this.setRefreshCookie(res, session);
      return this.publicSession(session);
    } catch (e) {
      const code = (e as { response?: { code?: string } }).response?.code;
      if (code !== 'REFRESH_RACE') this.clearRefreshCookie(res);
      throw e;
    }
  }

  @Post('logout')
  @HttpCode(200)
  @ApiBearerAuth()
  @AllowPendingPasswordChange()
  @ApiOperation({ summary: 'Encerrar a sessão atual' })
  async logout(@CurrentUser() user: AuthUser, @ReqContext() ctx: RequestContext, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(user, ctx);
    this.clearRefreshCookie(res);
    return { success: true };
  }

  @Get('me')
  @ApiBearerAuth()
  @AllowPendingPasswordChange()
  @ApiOperation({ summary: 'Dados e permissões do usuário conectado' })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.getProfile(user.id);
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Solicitar link de redefinição de senha (resposta idêntica para qualquer e-mail)' })
  async forgot(@Body() dto: ForgotPasswordDto, @ReqContext() ctx: RequestContext) {
    await this.auth.forgotPassword(dto.email, ctx);
    return { message: 'Se o e-mail estiver cadastrado, você receberá as instruções de redefinição em instantes.' };
  }

  @Post('reset-password')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Redefinir a senha com o token temporário' })
  async reset(@Body() dto: ResetPasswordDto, @ReqContext() ctx: RequestContext) {
    await this.auth.resetPassword(dto.token, dto.password, ctx);
    return { message: 'Senha redefinida com sucesso. Entre com a nova senha.' };
  }

  @Post('change-password')
  @HttpCode(200)
  @ApiBearerAuth()
  @AllowPendingPasswordChange()
  @ApiOperation({ summary: 'Alterar a própria senha (encerra as demais sessões)' })
  change(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto, @ReqContext() ctx: RequestContext) {
    return this.auth.changePassword(user, dto.currentPassword, dto.newPassword, ctx);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sessões ativas do usuário conectado' })
  sessions(@CurrentUser() user: AuthUser) {
    return this.auth.listSessions(user);
  }

  @Delete('sessions/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Encerrar uma sessão específica' })
  revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqContext() ctx: RequestContext) {
    return this.auth.revokeSession(user, id, ctx);
  }

  @Delete('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Encerrar todas as outras sessões' })
  revokeOthers(@CurrentUser() user: AuthUser, @ReqContext() ctx: RequestContext) {
    return this.auth.revokeOtherSessions(user, ctx);
  }
}
