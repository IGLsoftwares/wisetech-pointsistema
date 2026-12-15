import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsBoolean, IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { OvertimePolicy, ScheduleType } from '../../../generated/prisma/client';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class ScheduleDayDto {
  @ApiProperty({ description: '0=domingo…6=sábado, ou posição no ciclo da escala' }) @IsInt() @Min(0) @Max(365) dayIndex: number;
  @ApiProperty() @IsBoolean() isWorkday: boolean;
  @ApiPropertyOptional({ example: '08:00' }) @IsOptional() @Matches(HHMM, { message: 'Horário inválido (HH:MM).' }) start?: string;
  @ApiPropertyOptional({ example: '17:00' }) @IsOptional() @Matches(HHMM, { message: 'Horário inválido (HH:MM).' }) end?: string;
  @ApiPropertyOptional({ example: '12:00' }) @IsOptional() @Matches(HHMM, { message: 'Horário inválido (HH:MM).' }) breakStart?: string;
  @ApiPropertyOptional({ example: '13:00' }) @IsOptional() @Matches(HHMM, { message: 'Horário inválido (HH:MM).' }) breakEnd?: string;
  @ApiPropertyOptional({ description: 'Somente FLEXIBLE: carga do dia em minutos' }) @IsOptional() @IsInt() @Min(0) @Max(1440) expectedMinutes?: number;
}

export class ScheduleRulesDto {
  @ApiProperty() @IsInt() @Min(0) @Max(120) toleranceEntryMinutes: number;
  @ApiProperty() @IsInt() @Min(0) @Max(120) toleranceExitMinutes: number;
  @ApiProperty() @IsInt() @Min(0) @Max(240) dailyToleranceMinutes: number;
  @ApiProperty() @IsInt() @Min(0) @Max(600) minBreakMinutes: number;
  @ApiPropertyOptional({ example: '22:00' }) @IsOptional() @Matches(HHMM) nightStart?: string;
  @ApiPropertyOptional({ example: '05:00' }) @IsOptional() @Matches(HHMM) nightEnd?: string;
  @ApiProperty() @IsBoolean() reducedNightHour: boolean;
  @ApiProperty({ enum: OvertimePolicy }) @IsEnum(OvertimePolicy) overtimePolicy: OvertimePolicy;
  @ApiProperty() @IsBoolean() timeBankEnabled: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(730) timeBankExpirationDays?: number;
  @ApiPropertyOptional({ description: 'Instrumento aplicável (CLT, CCT, acordo…)' }) @IsOptional() @Transform(trim) @IsString() @MaxLength(200) legalInstrument?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(366) cycleLengthDays?: number;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) cycleAnchorDate?: string;
}

export class CreateScheduleDto extends ScheduleRulesDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(3, { message: 'Informe o nome.' }) @MaxLength(100) name: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(250) description?: string;
  @ApiProperty({ enum: ScheduleType }) @IsEnum(ScheduleType) type: ScheduleType;
  @ApiProperty({ example: '2026-01-01' }) @Matches(DATE, { message: 'Data de vigência inválida.' }) effectiveFrom: string;
  @ApiProperty({ type: [ScheduleDayDto] }) @ValidateNested({ each: true }) @Type(() => ScheduleDayDto) @ArrayMinSize(1) @ArrayMaxSize(366) days: ScheduleDayDto[];
}

export class NewVersionDto extends ScheduleRulesDto {
  @ApiProperty({ example: '2026-12-01' }) @Matches(DATE, { message: 'Data de vigência inválida.' }) effectiveFrom: string;
  @ApiProperty() @IsString() @MinLength(5, { message: 'Informe o motivo da alteração.' }) @MaxLength(300) changeReason: string;
  @ApiProperty({ type: [ScheduleDayDto] }) @ValidateNested({ each: true }) @Type(() => ScheduleDayDto) @ArrayMinSize(1) @ArrayMaxSize(366) days: ScheduleDayDto[];
}

export class UpdateScheduleMetaDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(3) @MaxLength(100) name?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(250) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}
