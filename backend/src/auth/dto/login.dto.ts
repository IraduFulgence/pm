import { IsEmail, IsString, MinLength } from 'class-validator';
import { LowerCase } from '../../common/validators.js';

export class LoginDto {
  @LowerCase()
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;
}
