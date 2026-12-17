import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDay } from '../../common/validators.js';

export class CreateTimeEntryDto {
  @IsUUID()
  taskId: string;

  /** Defaults to yourself. Only managers can log hours for someone else. */
  @IsOptional()
  @IsUUID()
  memberId?: string;

  @IsDay()
  date: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.05)
  @Max(24)
  hours: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsBoolean()
  billable?: boolean;
}

export class ListTimeEntriesDto {
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsUUID()
  memberId?: string;

  @IsOptional()
  @IsDay()
  from?: string;

  @IsOptional()
  @IsDay()
  to?: string;
}

export class StartTimerDto {
  @IsUUID()
  taskId: string;
}

export class StopTimerDto {
  /** The user's local date; defaults to the server's. */
  @IsOptional()
  @IsDay()
  date?: string;
}
