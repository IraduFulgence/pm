import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsDay, IsText } from '../../common/validators.js';

export class CreatePhaseDto {
  @IsUUID()
  projectId: string;

  @IsText(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  deliverable?: string;

  @IsDay()
  startDate: string;

  @IsDay()
  dueDate: string;
}

export class UpdatePhaseDto extends PartialType(
  OmitType(CreatePhaseDto, ['projectId']),
  { skipNullProperties: false },
) {}
