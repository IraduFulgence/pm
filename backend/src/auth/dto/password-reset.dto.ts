import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { LowerCase } from '../../common/validators.js';

export class ForgotPasswordDto {
  @LowerCase()
  @IsEmail()
  @MaxLength(100)
  email: string;
}

export class ResetPasswordWithTokenDto {
  /** From the link in the email */
  @IsString()
  @MaxLength(100)
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;
}
