import type { PlanId } from '../common/enums.js';

/** What each rental plan allows; null means unlimited. Keep in step with frontend/src/lib/plans.ts. */
export const PLANS: Record<
  PlanId,
  {
    label: string;
    seats: number | null;
    projects: number | null;
    /** Megabytes of task files */
    storageMb: number | null;
  }
> = {
  starter: { label: 'Starter', seats: 5, projects: 3, storageMb: 500 },
  business: { label: 'Business', seats: 25, projects: 15, storageMb: 5000 },
  enterprise: {
    label: 'Enterprise',
    seats: null,
    projects: null,
    storageMb: null,
  },
};

export const atLimit = (used: number, limit: number | null) =>
  limit !== null && used >= limit;
