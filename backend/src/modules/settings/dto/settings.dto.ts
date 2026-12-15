import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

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
