import { BadRequestException } from '@nestjs/common';

/** Postgres returns numeric columns as strings; the API works with numbers. */
export const numeric = {
  to: (value?: number | null) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};

/** Only the fields the client sent. DTO instances hold `undefined` for the rest. */
export function defined<T extends object>(dto: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(dto).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/** Today, or `days` from it, as yyyy-MM-dd in the server's time zone. */
export function day(days = 0, from = new Date()): string {
  const d = new Date(
    from.getFullYear(),
    from.getMonth(),
    from.getDate() + days,
  );
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export function assertDateOrder(
  start?: string | null,
  end?: string | null,
): void {
  if (start && end && end < start) {
    throw new BadRequestException('The end date is before the start date');
  }
}
