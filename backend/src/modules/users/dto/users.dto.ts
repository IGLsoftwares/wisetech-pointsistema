import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { UserStatus } from '../../../generated/prisma/client';
import { PaginationQueryDto } from '../../../common/http/pagination';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
export const ROLE_CODES = ['ADMIN', 'RH'] as const;

export class CreateUserDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(3, { message: 'Informe o nome completo.' }) @MaxLength(160) name: string;
  @ApiProperty() @Transform(trimLower) @IsEmail({}, { message: 'Informe um e-mail válido.' }) @MaxLength(200) email: string;
  @ApiProperty({ enum: ROLE_CODES }) @IsIn(ROLE_CODES, { message: 'Perfil inválido.' }) roleCode: (typeof ROLE_CODES)[number];
  @ApiProperty({ description: 'Senha inicial — o usuário deverá trocá-la no primeiro acesso' })
  @IsString()
  @MaxLength(128)
  password: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(3) @MaxLength(160) name?: string;
  @ApiPropertyOptional({ enum: ROLE_CODES }) @IsOptional() @IsIn(ROLE_CODES, { message: 'Perfil inválido.' }) roleCode?: (typeof ROLE_CODES)[number];
  @ApiPropertyOptional({ enum: UserStatus }) @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @ApiPropertyOptional({ description: 'Justificativa da alteração (registrada na auditoria)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  justification?: string;
}

export class AdminResetPasswordDto {
  @ApiProperty() @IsString() @MaxLength(128) password: string;
}

export class UsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional({ enum: UserStatus }) @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @ApiPropertyOptional({ enum: ROLE_CODES }) @IsOptional() @IsIn(ROLE_CODES) roleCode?: string;
}
