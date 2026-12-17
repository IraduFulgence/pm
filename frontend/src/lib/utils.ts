import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { differenceInCalendarDays, format, isValid, parseISO } from "date-fns";
import type { Priority, ProjectStatus, RiskLevel, TaskStatus } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function toISODate(d: Date) {
  return format(d, "yyyy-MM-dd");
}

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = parseISO(value);
  return isValid(d) ? d : null;
}

export function fmtDate(value: string | null | undefined, pattern = "MMM d") {
  const d = parseDate(value);
  return d ? format(d, pattern) : "—";
}

export function daysUntil(value: string | null | undefined) {
  const d = parseDate(value);
  if (!d) return null;
  return differenceInCalendarDays(d, new Date());
}

export function isOverdue(due: string | null, status: TaskStatus) {
  const n = daysUntil(due);
  return n !== null && n < 0 && status !== "done";
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "RWF", "KES", "NGN", "ZAR"];

export function fmtMoney(amount: number, currency = "EUR") {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${amount.toFixed(0)} ${currency}`;
  }
}

export function pct(part: number, total: number) {
  return total <= 0 ? 0 : Math.round((part / total) * 100);
}

export const TASK_STATUSES: { id: TaskStatus; label: string; dot: string }[] = [
  { id: "backlog", label: "Backlog", dot: "bg-slate-400" },
  { id: "todo", label: "To do", dot: "bg-sky-500" },
  { id: "in_progress", label: "In progress", dot: "bg-amber-500" },
  { id: "review", label: "In review", dot: "bg-violet-500" },
  { id: "done", label: "Done", dot: "bg-emerald-500" },
];

export const statusLabel = (s: TaskStatus) => TASK_STATUSES.find((x) => x.id === s)!.label;
export const statusDot = (s: TaskStatus) => TASK_STATUSES.find((x) => x.id === s)!.dot;

export const PRIORITIES: { id: Priority; label: string; cls: string }[] = [
  { id: "urgent", label: "Urgent", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400" },
  { id: "high", label: "High", cls: "bg-orange-500/15 text-orange-600 dark:text-orange-400" },
  { id: "medium", label: "Medium", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  { id: "low", label: "Low", cls: "bg-slate-500/15 text-slate-600 dark:text-slate-400" },
];

export const priorityMeta = (p: Priority) => PRIORITIES.find((x) => x.id === p)!;
export const priorityRank: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export const PROJECT_STATUSES: { id: ProjectStatus; label: string; cls: string }[] = [
  { id: "planning", label: "Planning", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-400" },
  { id: "active", label: "Active", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  { id: "on_hold", label: "On hold", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  { id: "completed", label: "Completed", cls: "bg-slate-500/15 text-slate-600 dark:text-slate-400" },
];

export const projectStatusMeta = (s: ProjectStatus) => PROJECT_STATUSES.find((x) => x.id === s)!;

export const LEVEL_SCORE: Record<RiskLevel, number> = { low: 1, medium: 2, high: 3 };
export function riskScore(p: RiskLevel, i: RiskLevel) {
  return LEVEL_SCORE[p] * LEVEL_SCORE[i];
}
export function riskSeverity(score: number) {
  if (score >= 6) return { label: "Critical", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400" };
  if (score >= 3) return { label: "Moderate", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400" };
  return { label: "Low", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" };
}

export const PROJECT_COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#14b8a6"];
