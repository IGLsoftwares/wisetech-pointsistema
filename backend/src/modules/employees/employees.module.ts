import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { AssignScheduleDto, CreateEmployeeDto, DeactivateEmployeeDto, EmployeesQueryDto, UpdateEmployeeDto } from './dto/employees.dto';
import { EmployeesService } from './employees.service';

class ReasonDto {
  @ApiProperty() @IsString() @MinLength(5, { message: 'Informe o motivo (mín. 5 caracteres).' }) @MaxLength(500) reason: string;
}
class PeriodQueryDto {
  @ApiProperty({ example: '2026-12-01' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) from: string;
  @ApiProperty({ example: '2026-12-31' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) to: string;
}

@ApiTags('Colaboradores')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(private readonly svc: EmployeesService) {}

  @Get() @RequirePermissions(PERMISSIONS.EMPLOYEES_READ) @ApiOperation({ summary: 'Listar (pesquisa por nome, matrícula, CPF, e-mail; filtros)' })
  list(@CurrentUser() u: AuthUser, @Query() q: EmployeesQueryDto) { return this.svc.list(u, q); }

  @Get(':id') @RequirePermissions(PERMISSIONS.EMPLOYEES_READ) @ApiOperation({ summary: 'Consultar colaborador' })
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }

  @Get(':id/summary') @RequirePermissions(PERMISSIONS.EMPLOYEES_READ) @ApiOperation({ summary: 'Resumo de frequência, horas e banco de horas no período' })
  summary(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: PeriodQueryDto) { return this.svc.summary(u, id, q.from, q.to); }

  @Get(':id/history') @RequirePermissions(PERMISSIONS.EMPLOYEES_READ) @ApiOperation({ summary: 'Histórico de alterações cadastrais' })
  history(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.history(u, id); }

  @Post() @RequirePermissions(PERMISSIONS.EMPLOYEES_WRITE) @ApiOperation({ summary: 'Cadastrar colaborador' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateEmployeeDto, @ReqContext() c: RequestContext) { return this.svc.create(u, dto, c); }

  @Patch(':id') @RequirePermissions(PERMISSIONS.EMPLOYEES_WRITE) @ApiOperation({ summary: 'Editar colaborador' })
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEmployeeDto, @ReqContext() c: RequestContext) { return this.svc.update(u, id, dto, c); }

  @Post(':id/deactivate') @RequirePermissions(PERMISSIONS.EMPLOYEES_WRITE) @ApiOperation({ summary: 'Desativar (lógico, histórico preservado)' })
  deactivate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeactivateEmployeeDto, @ReqContext() c: RequestContext) { return this.svc.deactivate(u, id, dto, c); }

  @Post(':id/reactivate') @RequirePermissions(PERMISSIONS.EMPLOYEES_WRITE) @ApiOperation({ summary: 'Reativar colaborador' })
  reactivate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto, @ReqContext() c: RequestContext) { return this.svc.reactivate(u, id, dto.reason, c); }

  @Post(':id/schedule') @RequirePermissions(PERMISSIONS.SCHEDULES_WRITE) @ApiOperation({ summary: 'Vincular jornada a partir de uma data (vigência)' })
  assign(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignScheduleDto, @ReqContext() c: RequestContext) { return this.svc.assignSchedule(u, id, dto, c); }
}

@Module({ controllers: [EmployeesController], providers: [EmployeesService], exports: [EmployeesService] })
export class EmployeesModule {}
