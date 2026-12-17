import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsDay, IsText } from '../../common/validators.js';

export class CreateSprintDto {
  @IsUUID()
  projectId: string;

  @IsText(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  goal?: string;

  @IsDay()
  startDate: string;

  @IsDay()
  endDate: string;
}

export class UpdateSprintDto extends PartialType(
  OmitType(CreateSprintDto, ['projectId']),
  { skipNullProperties: false },
) {}

export class CompleteSprintDto {
  /** The sprint unfinished tasks move to; left out or null sends them to the backlog. */
  @IsOptional()
  @IsUUID()
  moveTo?: string | null;
}
