import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { CreateScheduleDto, NewVersionDto, UpdateScheduleMetaDto } from './dto/schedules.dto';
import { SchedulesService } from './schedules.service';

@ApiTags('Jornadas')
@ApiBearerAuth()
@Controller('schedules')
export class SchedulesController {
  constructor(private readonly svc: SchedulesService) {}

  @Get() @RequirePermissions(PERMISSIONS.SCHEDULES_READ) @ApiOperation({ summary: 'Jornadas com a versão vigente' })
  list(@CurrentUser() u: AuthUser) { return this.svc.list(u); }

  @Get(':id') @RequirePermissions(PERMISSIONS.SCHEDULES_READ) @ApiOperation({ summary: 'Jornada com histórico de versões' })
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }

  @Post() @RequirePermissions(PERMISSIONS.SCHEDULES_WRITE) @ApiOperation({ summary: 'Criar jornada' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateScheduleDto, @ReqContext() c: RequestContext) { return this.svc.create(u, dto, c); }

  @Post(':id/versions') @RequirePermissions(PERMISSIONS.SCHEDULES_WRITE) @ApiOperation({ summary: 'Alterar regras/horários com nova data de vigência' })
  version(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NewVersionDto, @ReqContext() c: RequestContext) { return this.svc.newVersion(u, id, dto, c); }

  @Patch(':id') @RequirePermissions(PERMISSIONS.SCHEDULES_WRITE) @ApiOperation({ summary: 'Renomear ou desativar jornada' })
  meta(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateScheduleMetaDto, @ReqContext() c: RequestContext) { return this.svc.updateMeta(u, id, dto, c); }
}

@Module({ controllers: [SchedulesController], providers: [SchedulesService] })
export class SchedulesModule {}
