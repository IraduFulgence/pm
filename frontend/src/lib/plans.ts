import type { PlanId } from "./types";

/** The plans a super admin can choose, for describing them. The backend enforces its own copy: backend/src/organizations/plans.ts. */
export const PLANS: { id: PlanId; label: string; seats: number | null; projects: number | null }[] = [
  { id: "starter", label: "Starter", seats: 5, projects: 3 },
  { id: "business", label: "Business", seats: 25, projects: 15 },
  { id: "enterprise", label: "Enterprise", seats: null, projects: null },
];

export const atLimit = (used: number, limit: number | null) => limit !== null && used >= limit;

export const usageLabel = (used: number, limit: number | null) => `${used} of ${limit ?? "unlimited"}`;
