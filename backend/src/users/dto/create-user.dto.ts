import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsText, LowerCase, Trim } from '../../common/validators.js';
import { Role } from '../enums/role.enum.js';

export class CreateUserDto {
  @LowerCase()
  @IsEmail()
  @MaxLength(100)
  email: string;

  /** Leave it out to get a temporary password in the response. */
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72) // bcrypt ignores everything after 72 bytes
  password?: string;

  @IsText(100)
  name: string;

  @IsOptional()
  @IsText(100)
  phone?: string | null;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  title?: string;

  @IsOptional()
  @Matches(/^#[0-9a-f]{6}$/i)
  color?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(168)
  capacityHours?: number;

  /** Projects whose team the new member joins right away. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  projectIds?: string[];

  /** Email the login details to the new member; on unless false */
  @IsOptional()
  @IsBoolean()
  sendEmail?: boolean;
}
