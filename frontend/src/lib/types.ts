export type ID = string;

/** Same values as the backend's `Role` enum. */
export type Role = "super_admin" | "admin" | "project_manager" | "staff";

export type PlanId = "starter" | "business" | "enterprise";

/** A customer renting a space on the platform. All its people and projects stay inside it. */
export interface Organization {
  id: ID;
  name: string;
  plan: PlanId;
  status: "active" | "suspended";
  currency: string;
  weekStartsOn: 0 | 1;
  createdAt: string;
  limits: { label: string; seats: number | null; projects: number | null; storageMb: number | null }; // null = unlimited
  usage: { members: number; projects: number; storage: number }; // storage in bytes
}

/** An organization as the super admin's list shows it. */
export interface OrganizationSummary extends Organization {
  admins: { id: ID; name: string; email: string }[];
}

export interface Member {
  id: ID;
  orgId: ID | null; // null for super admins, who belong to the platform
  name: string;
  email?: string; // staff don't see colleagues' contact details
  role: Role;
  title: string;
  color: string;
  capacityHours: number; // weekly capacity
}

export type ProjectStatus = "planning" | "active" | "on_hold" | "completed";

export type Methodology = "scrum" | "kanban" | "waterfall" | "hybrid";

export interface Project {
  id: ID;
  orgId: ID;
  methodology: Methodology;
  wipLimits: Partial<Record<TaskStatus, number>>; // Kanban: most tasks allowed per column
  name: string;
  key: string; // short code, e.g. "WEB"
  description: string;
  color: string;
  status: ProjectStatus;
  startDate: string; // ISO date (yyyy-MM-dd)
  dueDate: string;
  ownerId: ID;
  memberIds: ID[];
  budget: number; // the server keeps it from staff; it is 0 for them
  // A project manager asked for deletion and no admin has decided yet; always empty for staff
  deletionRequestedAt: string | null;
  deletionRequestedById: ID | null;
  deletionReason: string;
  createdAt: string;
}

export type TaskStatus = "backlog" | "todo" | "in_progress" | "review" | "done";
export type TaskType = "story" | "task" | "bug";
export type Priority = "low" | "medium" | "high" | "urgent";

export interface Subtask {
  id: ID;
  title: string;
  done: boolean;
  /** Someone on the team; may differ from the task's assignee */
  assigneeId: ID | null;
  dueDate: string | null;
}

/** A plain comment, or the note left with a review decision */
export type CommentKind = "comment" | "approved" | "changes_requested";

export interface Comment {
  id: ID;
  authorId: ID | null; // null once the author was removed
  body: string;
  /** The thread it replies to; threads are one level deep */
  parentId: ID | null;
  kind: CommentKind;
  editedAt: string | null;
  createdAt: string; // ISO datetime
}

/** A file on a task, or on one of its comments */
export interface Attachment {
  id: ID;
  commentId: ID | null;
  uploadedById: ID | null;
  fileName: string;
  mimeType: string;
  size: number; // bytes
  createdAt: string;
}

export interface Task {
  id: ID;
  number: number; // per-workspace running number, shown as KEY-123
  projectId: ID;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assigneeId: ID | null;
  startDate: string | null;
  dueDate: string | null;
  estimateHours: number;
  labels: string[];
  subtasks: Subtask[];
  comments: Comment[];
  attachments: Attachment[];
  /** Who checks the work before it is done; the last reviewer stays afterwards */
  reviewerId: ID | null;
  /** Set while the task waits in Review */
  reviewRequestedAt: string | null;
  milestoneId: ID | null;
  type: TaskType;
  storyPoints: number | null;
  sprintId: ID | null; // null = product backlog
  phaseId: ID | null;
  order: number; // position within its status column
  createdAt: string;
  completedAt: string | null;
}

/** Scrum: a fixed period of work. One per project is active at a time. */
export interface Sprint {
  id: ID;
  projectId: ID;
  name: string;
  goal: string;
  startDate: string;
  endDate: string;
  status: "planned" | "active" | "completed";
  // Recorded when the sprint completes, because unfinished tasks then move on
  committedPoints: number;
  completedPoints: number;
}

/** Waterfall: a stage that must be approved before the next one starts. */
export interface Phase {
  id: ID;
  projectId: ID;
  name: string;
  deliverable: string;
  startDate: string;
  dueDate: string;
  order: number;
  approvedAt: string | null;
  approvedById: ID | null;
}

export interface Milestone {
  id: ID;
  projectId: ID;
  title: string;
  description: string;
  dueDate: string;
  done: boolean;
}

export interface TimeEntry {
  id: ID;
  taskId: ID;
  memberId: ID | null; // null once the person was removed
  date: string; // yyyy-MM-dd
  hours: number;
  note: string;
  billable: boolean;
}

export type ExpenseCategory = "Labor" | "Software" | "Hardware" | "Services" | "Travel" | "Other";

export interface Expense {
  id: ID;
  projectId: ID;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
}

export type RiskKind = "risk" | "issue";
export type RiskLevel = "low" | "medium" | "high";
export type RiskStatus = "open" | "mitigating" | "closed";

export interface Risk {
  id: ID;
  projectId: ID;
  kind: RiskKind;
  title: string;
  description: string;
  probability: RiskLevel;
  impact: RiskLevel;
  status: RiskStatus;
  ownerId: ID | null;
  mitigation: string;
  createdAt: string;
}

export interface Activity {
  id: ID;
  memberId: ID | null;
  projectId: ID;
  message: string;
  at: string; // ISO datetime
}

export type WidgetId =
  | "stats"
  | "myTasks"
  | "statusChart"
  | "projects"
  | "upcoming"
  | "workload"
  | "activity"
  | "risks";

export interface Settings {
  workspaceName: string; // name, currency and week start come from the open organization
  currentUserId: ID;
  theme: "light" | "dark" | "system";
  currency: string;
  weekStartsOn: 0 | 1;
  dashboardWidgets: WidgetId[];
  hiddenWidgets: WidgetId[];
  /** The daily email with open and overdue tasks */
  emailReminders: boolean;
}

/** The signed-in person, with their personal settings. */
export interface Me extends Member {
  preferences: Partial<Pick<Settings, "theme" | "dashboardWidgets" | "hiddenWidgets" | "emailReminders">>;
}

/** Login details a manager sent: `password` only when the server made one up; `emailed` null when no email was asked for. */
export interface SentLogin {
  password?: string;
  emailed: boolean | null;
}

/** The answer to `GET /workspace`: the open organization and everything in it the user may see. */
export interface Workspace {
  organization: Organization;
  me: Me;
  members: Member[];
  projects: Project[];
  tasks: Task[];
  milestones: Milestone[];
  sprints: Sprint[];
  phases: Phase[];
  timeEntries: TimeEntry[];
  expenses: Expense[];
  risks: Risk[];
  activities: Activity[];
  timer: { taskId: ID; startedAt: string } | null;
}
