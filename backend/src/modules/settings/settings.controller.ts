import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { UpdateCompanyDto, UpdateLaborRulesDto } from './dto/settings.dto';
import { SettingsService } from './settings.service';

class RetentionDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(30) @Max(3650) loginAttemptsDays?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(7) @Max(3650) revokedSessionsDays?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) justification?: string;
}

@ApiTags('Configurações')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: 'Configurações da empresa e políticas de segurança vigentes' })
  get(@CurrentUser() user: AuthUser) {
    return this.settings.get(user);
  }

  @Put('company')
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Atualizar dados da empresa e fuso horário' })
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateCompanyDto, @ReqContext() ctx: RequestContext) {
    return this.settings.updateCompany(user, dto, ctx);
  }

  @Put('labor-rules')
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Parâmetros legais da jornada (carga semanal máxima, descansos semanais — escala 5x2)' })
  labor(@CurrentUser() user: AuthUser, @Body() dto: UpdateLaborRulesDto, @ReqContext() ctx: RequestContext) {
    return this.settings.updateLaborRules(user, dto, ctx);
  }

  @Get('retention')
  @RequirePermissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: 'Política de retenção de dados operacionais' })
  retention(@CurrentUser() user: AuthUser) {
    return this.settings.retention(user);
  }

  @Put('retention')
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Alterar prazos de retenção' })
  updateRetention(@CurrentUser() user: AuthUser, @Body() dto: RetentionDto, @ReqContext() ctx: RequestContext) {
    return this.settings.updateRetention(user, dto, ctx);
  }

  @Post('retention/purge')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Executar limpeza de dados operacionais vencidos (auditado)' })
  purge(@CurrentUser() user: AuthUser, @ReqContext() ctx: RequestContext) {
    return this.settings.purge(user, ctx);
  }
}
