import { startOfMonth, subDays } from "date-fns";
import type { Expense, ID, Member, Project, Risk, Task, TimeEntry } from "./types";
import { daysUntil, isOverdue, pct, toISODate } from "./utils";

/** Everything the Reports page shows and downloads is worked out here, so the screen and the files always agree. */

export type Period = "all" | "7" | "30" | "90" | "month";

export const PERIODS: { id: Period; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "month", label: "This month" },
  { id: "7", label: "Last 7 days" },
  { id: "30", label: "Last 30 days" },
  { id: "90", label: "Last 90 days" },
];

/** The first day that counts (yyyy-MM-dd), or null for all time. */
export function periodStart(period: Period, today = new Date()): string | null {
  if (period === "all") return null;
  return toISODate(period === "month" ? startOfMonth(today) : subDays(today, Number(period) - 1));
}

/** One person's work, on one project or across several. */
export interface StaffRow {
  member: Member | null; // null: hours of people who were removed since
  /** Still open, or completed within the period */
  assigned: number;
  completed: number;
  /** Share of completed tasks with a due date that were finished by it; null when there are none */
  onTime: number | null;
  open: number;
  overdue: number;
  points: number;
  hours: number;
}

export interface ProjectRow {
  project: Project;
  manager: Member | undefined;
  tasks: number;
  done: number;
  progress: number;
  overdue: number;
  estimate: number;
  logged: number;
  spent: number;
  budgetUsed: number;
  health: "Closed" | "On track" | "Watch" | "At risk";
}

export interface Report {
  from: string | null;
  /** How the projects stand today, whatever the period */
  projects: ProjectRow[];
  staffByProject: { project: Project; staff: StaffRow[] }[];
  staff: StaffRow[];
  /** Open tasks and those completed within the period */
  tasks: Task[];
  totals: Omit<StaffRow, "member">;
}

interface Source {
  members: Member[];
  projects: Project[];
  tasks: Task[];
  timeEntries: TimeEntry[];
  expenses: Expense[];
  risks: Risk[];
}

const sum = <T>(list: T[], value: (item: T) => number) => list.reduce((total, item) => total + value(item), 0);

/** The day a task was completed, in the reader's time zone. */
const completedOn = (t: Task) => (t.completedAt ? toISODate(new Date(t.completedAt)) : null);

/** `tasks` are the ones that count for the period, `entries` the hours logged in it. */
function figures(tasks: Task[], entries: TimeEntry[]): Omit<StaffRow, "member"> {
  const done = tasks.filter((t) => t.status === "done");
  const due = done.filter((t) => t.dueDate && t.completedAt);
  return {
    assigned: tasks.length,
    completed: done.length,
    onTime: due.length ? pct(due.filter((t) => completedOn(t)! <= t.dueDate!).length, due.length) : null,
    open: tasks.length - done.length,
    overdue: tasks.filter((t) => isOverdue(t.dueDate, t.status)).length,
    points: sum(done, (t) => t.storyPoints ?? 0),
    hours: sum(entries, (e) => e.hours),
  };
}

function staffRows(members: Member[], team: Set<ID>, tasks: Task[], entries: TimeEntry[]): StaffRow[] {
  const rows: StaffRow[] = members
    .map((member) => ({
      member,
      ...figures(
        tasks.filter((t) => t.assigneeId === member.id),
        entries.filter((e) => e.memberId === member.id),
      ),
    }))
    .filter((r) => team.has(r.member.id) || r.assigned || r.hours)
    .sort((a, b) => a.member.name.localeCompare(b.member.name));
  const former = entries.filter((e) => !e.memberId);
  return former.length ? [...rows, { member: null, ...figures([], former) }] : rows;
}

function projectRow(project: Project, s: Source): ProjectRow {
  const tasks = s.tasks.filter((t) => t.projectId === project.id);
  const ids = new Set(tasks.map((t) => t.id));
  const done = tasks.filter((t) => t.status === "done").length;
  const overdue = tasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
  const spent = sum(s.expenses.filter((e) => e.projectId === project.id), (e) => e.amount);
  const progress = pct(done, tasks.length);
  const budgetUsed = pct(spent, project.budget);
  // Rough schedule check: compare progress with elapsed time
  const started = -(daysUntil(project.startDate) ?? 0);
  const elapsed = pct(started, started + (daysUntil(project.dueDate) ?? 0));
  const highRisk = s.risks.some((r) => r.projectId === project.id && r.status !== "closed" && r.impact === "high");
  const score =
    (overdue > 2 ? 2 : overdue > 0 ? 1 : 0) + (budgetUsed > 100 ? 2 : budgetUsed > 85 ? 1 : 0) + (elapsed - progress > 25 ? 1 : 0) + (highRisk ? 1 : 0);
  return {
    project,
    manager: s.members.find((m) => m.id === project.ownerId),
    tasks: tasks.length,
    done,
    progress,
    overdue,
    estimate: sum(tasks, (t) => t.estimateHours),
    logged: sum(s.timeEntries.filter((e) => ids.has(e.taskId)), (e) => e.hours),
    spent,
    budgetUsed,
    health: project.status === "completed" ? "Closed" : score >= 3 ? "At risk" : score >= 1 ? "Watch" : "On track",
  };
}

/** `projectId` null reports on every project the reader can see; the server only sends those. */
export function buildReport(s: Source, projectId: ID | null, period: Period): Report {
  const from = periodStart(period);
  const projects = s.projects.filter((p) => !projectId || p.id === projectId);
  const inScope = new Set(projects.map((p) => p.id));
  const all = s.tasks.filter((t) => inScope.has(t.projectId));
  const projectOf = new Map(all.map((t) => [t.id, t.projectId]));
  const tasks = all.filter((t) => t.status !== "done" || !from || (completedOn(t) ?? "") >= from);
  const entries = s.timeEntries.filter((e) => projectOf.has(e.taskId) && (!from || e.date >= from));
  return {
    from,
    projects: projects.map((p) => projectRow(p, s)),
    staffByProject: projects.map((project) => ({
      project,
      staff: staffRows(
        s.members,
        new Set(project.memberIds),
        tasks.filter((t) => t.projectId === project.id),
        entries.filter((e) => projectOf.get(e.taskId) === project.id),
      ),
    })),
    staff: staffRows(s.members, new Set(projects.flatMap((p) => p.memberIds)), tasks, entries),
    tasks,
    totals: figures(tasks, entries),
  };
}
