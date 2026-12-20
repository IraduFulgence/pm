import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/validators.js';

export class DeletionRequestDto {
  /** Shown to the admin who decides. */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
