import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsISO8601,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

/** A calendar date, yyyy-MM-dd. */
export const IsDay = () =>
  applyDecorators(
    Matches(/^\d{4}-\d{2}-\d{2}$/, {
      message: '$property must be a date like 2026-01-31',
    }),
    IsISO8601({ strict: true }),
  );

export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Required text: trimmed, not empty, at most `max` characters. */
export const IsText = (max: number) =>
  applyDecorators(Trim(), IsString(), IsNotEmpty(), MaxLength(max));

/** Emails are stored and compared in lower case. */
export const LowerCase = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
