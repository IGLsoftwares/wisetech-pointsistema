import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { AttendanceStatus } from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../../common/http/pagination';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class AttendanceQueryDto extends PaginationQueryDto {
  @ApiProperty({ example: '2026-12-01' }) @Matches(DATE, { message: 'Data inicial inválida.' }) from: string;
  @ApiProperty({ example: '2026-12-15' }) @Matches(DATE, { message: 'Data final inválida.' }) to: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional({ enum: AttendanceStatus }) @IsOptional() @IsEnum(AttendanceStatus) status?: AttendanceStatus;
  @ApiPropertyOptional({ enum: ['DEVICE', 'IMPORT', 'MANUAL', 'DEMO'] }) @IsOptional() @IsIn(['DEVICE', 'IMPORT', 'MANUAL', 'DEMO']) origin?: string;
}

export class MonthQueryDto {
  @ApiProperty() @IsUUID() employeeId: string;
  @ApiProperty({ example: '2026-12' }) @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Mês inválido (AAAA-MM).' }) month: string;
}

export class CreateAdjustmentDto {
  @ApiProperty() @IsUUID() employeeId: string;
  @ApiProperty({ example: '2026-12-10' }) @Matches(DATE) date: string;
  @ApiProperty({ enum: ['ADD_PUNCH', 'DISREGARD_PUNCH', 'ALLOWANCE'] }) @IsIn(['ADD_PUNCH', 'DISREGARD_PUNCH', 'ALLOWANCE']) type: 'ADD_PUNCH' | 'DISREGARD_PUNCH' | 'ALLOWANCE';
  @ApiPropertyOptional({ example: '08:00' }) @ValidateIf((o) => o.type === 'ADD_PUNCH') @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Horário inválido (HH:MM).' }) time?: string;
  @ApiPropertyOptional({ description: 'A marcação incluída é no dia seguinte (jornada que vira o dia)' }) @IsOptional() @IsBoolean() nextDay?: boolean;
  @ApiPropertyOptional() @ValidateIf((o) => o.type === 'DISREGARD_PUNCH') @IsUUID('all', { message: 'Selecione a marcação.' }) timeRecordId?: string;
  @ApiPropertyOptional() @ValidateIf((o) => o.type === 'ALLOWANCE') @IsInt() @Min(1) @Max(1440) minutes?: number;
  @ApiProperty() @IsString() @MinLength(5, { message: 'A justificativa é obrigatória (mín. 5 caracteres).' }) @MaxLength(500) reason: string;
}

export class RevokeDto {
  @ApiProperty() @IsString() @MinLength(5, { message: 'Informe o motivo.' }) @MaxLength(500) reason: string;
}

export class RecalcDto {
  @ApiProperty() @Matches(DATE) from: string;
  @ApiProperty() @Matches(DATE) to: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
}
