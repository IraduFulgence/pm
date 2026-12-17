import { PartialType } from '@nestjs/mapped-types';
import { IsEmail, IsIn, IsOptional, Matches, MaxLength } from 'class-validator';
import {
  ORG_STATUSES,
  PLAN_IDS,
  type OrgStatus,
  type PlanId,
} from '../../common/enums.js';
import { IsText, LowerCase } from '../../common/validators.js';

const CURRENCY = /^[A-Z]{3}$/;

export class CreateOrganizationDto {
  @IsText(100)
  name: string;

  @IsIn(PLAN_IDS)
  plan: PlanId;

  @IsOptional()
  @Matches(CURRENCY)
  currency?: string;

  @IsText(100)
  adminName: string;

  @LowerCase()
  @IsEmail()
  @MaxLength(100)
  adminEmail: string;
}

class OrganizationPatch {
  @IsText(100)
  name: string;

  @IsIn(PLAN_IDS)
  plan: PlanId;

  @IsIn(ORG_STATUSES)
  status: OrgStatus;
}

/** What a super admin may change. */
export class UpdateOrganizationDto extends PartialType(OrganizationPatch, {
  skipNullProperties: false,
}) {}

class OrganizationSettings {
  @IsText(100)
  name: string;

  @Matches(CURRENCY)
  currency: string;

  @IsIn([0, 1])
  weekStartsOn: 0 | 1;
}

/** What the organization's own admin may change. */
export class UpdateSettingsDto extends PartialType(OrganizationSettings, {
  skipNullProperties: false,
}) {}
