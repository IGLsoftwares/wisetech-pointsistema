import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class LoginDto {
  @ApiProperty({ example: 'admin@wisetech.demo' })
  @Transform(trimLower)
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(200)
  email: string;

  @ApiProperty({ example: '********' })
  @IsString()
  @IsNotEmpty({ message: 'Informe a senha.' })
  @MaxLength(128)
  password: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @Transform(trimLower)
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(200)
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Token recebido por e-mail' })
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token: string;

  @ApiProperty()
  @IsString()
  @MaxLength(128)
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'Informe a senha atual.' })
  @MaxLength(128)
  currentPassword: string;

  @ApiProperty()
  @IsString()
  @MaxLength(128)
  newPassword: string;
}
