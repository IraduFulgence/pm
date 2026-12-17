import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  METHODOLOGIES,
  PROJECT_STATUSES,
  type Methodology,
  type ProjectStatus,
} from '../../common/enums.js';
import { IsDay, IsText } from '../../common/validators.js';

class WipLimitsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  todo?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  in_progress?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  review?: number;
}

export class CreateProjectDto {
  @IsText(150)
  name: string;

  /** Made from the name's initials when left out. */
  @IsOptional()
  @Matches(/^[A-Z0-9]{1,6}$/)
  key?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @Matches(/^#[0-9a-f]{6}$/i)
  color?: string;

  @IsIn(METHODOLOGIES)
  methodology: Methodology;

  @IsOptional()
  @ValidateNested()
  @Type(() => WipLimitsDto)
  wipLimits?: WipLimitsDto;

  @IsOptional()
  @IsIn(PROJECT_STATUSES)
  status?: ProjectStatus;

  @IsDay()
  startDate: string;

  @IsDay()
  dueDate: string;

  /** The project manager: an admin or project manager of the organization. */
  @IsUUID()
  ownerId: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  memberIds?: string[];

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999_999_999_999)
  budget?: number;
}

export class UpdateProjectDto extends PartialType(CreateProjectDto, {
  skipNullProperties: false,
}) {}
