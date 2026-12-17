import { OmitType, PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IsDay, IsText } from '../../common/validators.js';

export class CreateMilestoneDto {
  @IsUUID()
  projectId: string;

  @IsText(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsDay()
  dueDate: string;

  @IsOptional()
  @IsBoolean()
  done?: boolean;
}

export class UpdateMilestoneDto extends PartialType(
  OmitType(CreateMilestoneDto, ['projectId']),
  { skipNullProperties: false },
) {}
