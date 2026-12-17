import type { PlanId } from "./types";

/** What each rental plan allows. `null` means unlimited. These limits are placeholders: edit them here. */
export const PLANS: { id: PlanId; label: string; seats: number | null; projects: number | null }[] = [
  { id: "starter", label: "Starter", seats: 5, projects: 3 },
  { id: "business", label: "Business", seats: 25, projects: 15 },
  { id: "enterprise", label: "Enterprise", seats: null, projects: null },
];

export const planOf = (id: PlanId) => PLANS.find((p) => p.id === id) ?? PLANS[0]!;

export const atLimit = (used: number, limit: number | null) => limit !== null && used >= limit;

export const usageLabel = (used: number, limit: number | null) => `${used} of ${limit ?? "unlimited"}`;
