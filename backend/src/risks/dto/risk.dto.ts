import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import {
  RISK_KINDS,
  RISK_LEVELS,
  RISK_STATUSES,
  type RiskKind,
  type RiskLevel,
  type RiskStatus,
} from '../../common/enums.js';
import { IsText } from '../../common/validators.js';

export class CreateRiskDto {
  @IsUUID()
  projectId: string;

  @IsIn(RISK_KINDS)
  kind: RiskKind;

  @IsText(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsIn(RISK_LEVELS)
  probability: RiskLevel;

  @IsIn(RISK_LEVELS)
  impact: RiskLevel;

  @IsOptional()
  @IsIn(RISK_STATUSES)
  status?: RiskStatus;

  @IsOptional()
  @IsUUID()
  ownerId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  mitigation?: string;
}

export class UpdateRiskDto extends PartialType(
  OmitType(CreateRiskDto, ['projectId']),
  { skipNullProperties: false },
) {}
