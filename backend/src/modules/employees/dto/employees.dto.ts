import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { EmployeeStatus } from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../../common/http/pagination';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const digits = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value);
const emptyToUndef = ({ value }: { value: unknown }) => (typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateEmployeeDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(3, { message: 'Informe o nome completo.' }) @MaxLength(160) fullName: string;
  @ApiProperty({ example: '000.000.001-91' }) @Transform(digits) @Matches(/^\d{11}$/, { message: 'CPF deve ter 11 dígitos.' }) cpf: string;
  @ApiProperty() @Transform(trim) @IsString() @MinLength(1, { message: 'Informe a matrícula.' }) @MaxLength(30) registration: string;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToUndef) @ValidateIf((o) => o.email !== null) @IsEmail({}, { message: 'E-mail inválido.' }) email?: string | null;
  @ApiPropertyOptional() @IsOptional() @Transform(digits) @ValidateIf((o) => o.phone !== '') @Matches(/^\d{10,11}$/, { message: 'Telefone deve ter DDD + número.' }) phone?: string;
  @ApiProperty() @IsUUID('all', { message: 'Selecione o cargo.' }) positionId: string;
  @ApiProperty() @IsUUID('all', { message: 'Selecione o departamento.' }) departmentId: string;
  @ApiProperty({ example: '2026-01-15' }) @Matches(DATE, { message: 'Data de admissão inválida.' }) admissionDate: string;
  @ApiPropertyOptional({ description: 'Jornada vinculada a partir da admissão' }) @IsOptional() @IsUUID() scheduleId?: string;
  @ApiPropertyOptional({ description: 'employeeNo no equipamento Hikvision' }) @IsOptional() @Transform(emptyToUndef) @IsString() @MaxLength(64) externalDeviceId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) administrativeNotes?: string;
}

export class UpdateEmployeeDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(3) @MaxLength(160) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(digits) @Matches(/^\d{11}$/, { message: 'CPF deve ter 11 dígitos.' }) cpf?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(30) registration?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToUndef) @ValidateIf((o) => o.email !== null) @IsEmail({}, { message: 'E-mail inválido.' }) email?: string | null;
  @ApiPropertyOptional() @IsOptional() @Transform(digits) @ValidateIf((o) => o.phone !== '') @Matches(/^\d{10,11}$/, { message: 'Telefone deve ter DDD + número.' }) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() positionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) admissionDate?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToUndef) @IsString() @MaxLength(64) externalDeviceId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) administrativeNotes?: string;
  @ApiPropertyOptional({ enum: ['ACTIVE', 'ON_LEAVE'] }) @IsOptional() @IsIn(['ACTIVE', 'ON_LEAVE']) status?: 'ACTIVE' | 'ON_LEAVE';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) justification?: string;
}

export class DeactivateEmployeeDto {
  @ApiPropertyOptional({ description: 'Data de desligamento' }) @IsOptional() @Matches(DATE) terminationDate?: string;
  @ApiProperty() @IsString() @MinLength(5, { message: 'Informe o motivo (mín. 5 caracteres).' }) @MaxLength(500) reason: string;
}

export class AssignScheduleDto {
  @ApiProperty() @IsUUID('all', { message: 'Selecione a jornada.' }) scheduleId: string;
  @ApiProperty({ example: '2026-12-01' }) @Matches(DATE, { message: 'Data de vigência inválida.' }) effectiveFrom: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class EmployeesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() positionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() scheduleId?: string;
  @ApiPropertyOptional({ enum: EmployeeStatus }) @IsOptional() @IsEnum(EmployeeStatus) status?: EmployeeStatus;
}
