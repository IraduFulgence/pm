// Allowed values, shared by the database columns and the request DTOs.
// They match the frontend's types in frontend/src/lib/types.ts.

export const PLAN_IDS = ['starter', 'business', 'enterprise'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const ORG_STATUSES = ['active', 'suspended'] as const;
export type OrgStatus = (typeof ORG_STATUSES)[number];

export const METHODOLOGIES = [
  'scrum',
  'kanban',
  'waterfall',
  'hybrid',
] as const;
export type Methodology = (typeof METHODOLOGIES)[number];

export const PROJECT_STATUSES = [
  'planning',
  'active',
  'on_hold',
  'completed',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const TASK_STATUSES = [
  'backlog',
  'todo',
  'in_progress',
  'review',
  'done',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  backlog: 'Backlog',
  todo: 'To do',
  in_progress: 'In progress',
  review: 'In review',
  done: 'Done',
};

export const TASK_TYPES = ['story', 'task', 'bug'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

/** A plain comment, or the note left with a review decision */
export const COMMENT_KINDS = [
  'comment',
  'approved',
  'changes_requested',
] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const SPRINT_STATUSES = ['planned', 'active', 'completed'] as const;
export type SprintStatus = (typeof SPRINT_STATUSES)[number];

export const EXPENSE_CATEGORIES = [
  'Labor',
  'Software',
  'Hardware',
  'Services',
  'Travel',
  'Other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const RISK_KINDS = ['risk', 'issue'] as const;
export type RiskKind = (typeof RISK_KINDS)[number];

export const RISK_LEVELS = ['low', 'medium', 'high'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const RISK_STATUSES = ['open', 'mitigating', 'closed'] as const;
export type RiskStatus = (typeof RISK_STATUSES)[number];
