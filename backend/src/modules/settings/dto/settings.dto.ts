import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const digits = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value);

export class UpdateCompanyDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(160) name?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(200) legalName?: string;
  @ApiPropertyOptional({ description: 'Somente dígitos (14)' })
  @IsOptional()
  @Transform(digits)
  @Matches(/^(\d{14})?$/, { message: 'CNPJ deve ter 14 dígitos.' })
  cnpj?: string;
  @ApiPropertyOptional({ example: 'America/Manaus' }) @IsOptional() @IsString() @MaxLength(64) timezone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) justification?: string;
}

export class UpdateLaborRulesDto {
  @ApiPropertyOptional({ description: 'Carga semanal máxima em minutos (2400 = 40h; 2520 = 42h)' }) @IsOptional() @IsInt() @Min(600) @Max(3600) maxWeeklyMinutes?: number;
  @ApiPropertyOptional({ description: 'Dias mínimos de descanso a cada 7 dias (5x2 = 2)' }) @IsOptional() @IsInt() @Min(1) @Max(3) minWeeklyRestDays?: number;
  @ApiPropertyOptional({ enum: ['BLOCK', 'WARN'] }) @IsOptional() @IsIn(['BLOCK', 'WARN']) enforcement?: 'BLOCK' | 'WARN';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) justification?: string;
}
