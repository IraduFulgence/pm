// import { IsEmail, IsEnum, IsString, MinLength } from 'class-validator';
import { IsEmail, IsEnum, IsString, MinLength } from 'class-validator';
import { Role } from '../enums/role.enum.js';

export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsString()
  name: string;
  @IsString()
  phone: string;

  @IsEnum(Role)
  role: Role = Role.STAFF;
}