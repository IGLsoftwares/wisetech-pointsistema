import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { UpdateCompanyDto, UpdateLaborRulesDto } from './dto/settings.dto';
import { SettingsService } from './settings.service';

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
}
