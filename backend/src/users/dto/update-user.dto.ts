import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsText, LowerCase, Trim } from '../../common/validators.js';
import { Role } from '../enums/role.enum.js';

class PreferencesDto {
  @IsOptional()
  @IsIn(['light', 'dark', 'system'])
  theme?: 'light' | 'dark' | 'system';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  dashboardWidgets?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  hiddenWidgets?: string[];

  @IsOptional()
  @IsBoolean()
  emailReminders?: boolean;
}

class Profile {
  @IsText(100)
  name: string;

  @IsOptional()
  @IsText(100)
  phone: string | null;

  @Trim()
  @IsString()
  @MaxLength(100)
  title: string;

  @Matches(/^#[0-9a-f]{6}$/i)
  color: string;
}

class UserPatch extends Profile {
  @LowerCase()
  @IsEmail()
  @MaxLength(100)
  email: string;

  @IsEnum(Role)
  role: Role;

  @IsInt()
  @Min(0)
  @Max(168)
  capacityHours: number;

  /** False blocks sign-in without removing the person. */
  @IsBoolean()
  isActive: boolean;
}

class MePatch extends Profile {
  @ValidateNested()
  @Type(() => PreferencesDto)
  preferences: PreferencesDto;
}

/** What an admin may change about a member. */
export class UpdateUserDto extends PartialType(UserPatch, {
  skipNullProperties: false,
}) {}

/** What people may change about themselves. */
export class UpdateMeDto extends PartialType(MePatch, {
  skipNullProperties: false,
}) {}

export class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  newPassword: string;
}

/** A manager sending new login details (no password: a temporary one) or setting a password. */
export class ResetPasswordDto {
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  /** Email the login details to the member; on unless false */
  @IsOptional()
  @IsBoolean()
  sendEmail?: boolean;
}

export class ListUsersDto {
  @IsOptional()
  @IsEnum(Role)
  role?: Role;
}
