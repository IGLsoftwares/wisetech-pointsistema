import { Body, Controller, Get, HttpCode, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BadRequestException } from '@nestjs/common';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { isDateString } from '../../common/time/tz';
import { AttendanceService } from './attendance.service';
import { AttendanceQueryDto, CreateAdjustmentDto, MonthQueryDto, RecalcDto, RevokeDto } from './dto/attendance.dto';

@ApiTags('Controle de ponto')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly svc: AttendanceService) {}

  @Get('days') @RequirePermissions(PERMISSIONS.ATTENDANCE_READ) @ApiOperation({ summary: 'Apuração diária (filtros: período, colaborador, departamento, situação, origem)' })
  days(@CurrentUser() u: AuthUser, @Query() q: AttendanceQueryDto) { return this.svc.listDays(u, q); }

  @Get('month') @RequirePermissions(PERMISSIONS.ATTENDANCE_READ) @ApiOperation({ summary: 'Visão mensal de um colaborador com totais' })
  month(@CurrentUser() u: AuthUser, @Query() q: MonthQueryDto) { return this.svc.month(u, q); }

  @Get('days/:employeeId/:date') @RequirePermissions(PERMISSIONS.ATTENDANCE_READ) @ApiOperation({ summary: 'Detalhes do dia: marcações originais, ajustes e cálculo' })
  detail(@CurrentUser() u: AuthUser, @Param('employeeId', ParseUUIDPipe) employeeId: string, @Param('date') date: string) {
    if (!isDateString(date)) throw new BadRequestException('Data inválida.');
    return this.svc.dayDetail(u, employeeId, date);
  }

  @Post('adjustments') @RequirePermissions(PERMISSIONS.ATTENDANCE_ADJUST) @ApiOperation({ summary: 'Correção administrativa (incluir, desconsiderar marcação ou abonar) com justificativa' })
  adjust(@CurrentUser() u: AuthUser, @Body() dto: CreateAdjustmentDto, @ReqContext() c: RequestContext) { return this.svc.createAdjustment(u, dto, c); }

  @Post('adjustments/:id/revoke') @HttpCode(200) @RequirePermissions(PERMISSIONS.ATTENDANCE_ADJUST) @ApiOperation({ summary: 'Revogar correção (registro preservado)' })
  revoke(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RevokeDto, @ReqContext() c: RequestContext) { return this.svc.revokeAdjustment(u, id, dto.reason, c); }

  @Post('recalculate') @HttpCode(200) @RequirePermissions(PERMISSIONS.ATTENDANCE_ADJUST) @ApiOperation({ summary: 'Recalcular apuração de um período' })
  recalc(@CurrentUser() u: AuthUser, @Body() dto: RecalcDto) { return this.svc.recalc(u, dto); }
}

@Module({ controllers: [AttendanceController], providers: [AttendanceService], exports: [AttendanceService] })
export class AttendanceModule {}
