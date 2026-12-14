export type ID = string;

export type Role = "Admin" | "Project Manager" | "Member" | "Viewer";

export interface Member {
  id: ID;
  name: string;
  email: string;
  role: Role;
  title: string;
  color: string;
  capacityHours: number; // weekly capacity
}

export type ProjectStatus = "planning" | "active" | "on_hold" | "completed";

export interface Project {
  id: ID;
  name: string;
  key: string; // short code, e.g. "WEB"
  description: string;
  color: string;
  status: ProjectStatus;
  startDate: string; // ISO date (yyyy-MM-dd)
  dueDate: string;
  ownerId: ID;
  memberIds: ID[];
  budget: number;
  createdAt: string;
}

export type TaskStatus = "backlog" | "todo" | "in_progress" | "review" | "done";
export type Priority = "low" | "medium" | "high" | "urgent";

export interface Subtask {
  id: ID;
  title: string;
  done: boolean;
}

export interface Comment {
  id: ID;
  authorId: ID;
  body: string;
  createdAt: string; // ISO datetime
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
  milestoneId: ID | null;
  order: number; // position within its status column
  createdAt: string;
  completedAt: string | null;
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
  memberId: ID;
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
  memberId: ID;
  projectId: ID | null;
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
  workspaceName: string;
  currentUserId: ID;
  theme: "light" | "dark" | "system";
  currency: string;
  weekStartsOn: 0 | 1;
  dashboardWidgets: WidgetId[];
  hiddenWidgets: WidgetId[];
}
