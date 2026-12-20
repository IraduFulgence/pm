import { format } from "date-fns";
import { PERIODS, type Period, type Report, type StaffRow } from "./report";
import type { Member, Project } from "./types";
import { fmtDate, fmtMoney, priorityMeta, projectStatusMeta, statusLabel } from "./utils";

/** A report as plain tables. The PDF and the Excel file are both written from this. */
export interface ReportFile {
  name: string; // without the extension
  title: string;
  /** What the report covers, as label and value */
  facts: [string, string][];
  summary: [string, Cell, Kind][];
  tables: Table[];
  currency: string;
}

export type Cell = string | number | null;
export type Kind = "text" | "number" | "hours" | "percent" | "money" | "date";

export interface Table {
  title: string;
  note?: string;
  columns: { label: string; kind: Kind; width: number }[]; // width in characters
  rows: Cell[][];
}

/** How a value reads in print. Excel gets the raw value instead, so it can calculate. */
export function cellText(value: Cell, kind: Kind, currency: string): string {
  if (value === null) return "–";
  if (typeof value === "string") return kind === "date" ? fmtDate(value, "d MMM yyyy") : value;
  if (kind === "percent") return `${value}%`;
  if (kind === "money") return fmtMoney(value, currency);
  if (kind === "hours") return value.toFixed(1);
  return String(value);
}

const STAFF_COLUMNS: Table["columns"] = [
  { label: "Name", kind: "text", width: 22 },
  { label: "Job title", kind: "text", width: 22 },
  { label: "Assigned", kind: "number", width: 10 },
  { label: "Completed", kind: "number", width: 11 },
  { label: "On time", kind: "percent", width: 10 },
  { label: "Open", kind: "number", width: 8 },
  { label: "Overdue", kind: "number", width: 10 },
  { label: "Story points", kind: "number", width: 12 },
  { label: "Hours logged", kind: "hours", width: 13 },
];

const staffCells = (r: StaffRow): Cell[] => [
  r.member?.name ?? "Former members",
  r.member?.title ?? "",
  r.assigned,
  r.completed,
  r.onTime,
  r.open,
  r.overdue,
  r.points,
  r.hours,
];

const STAFF_NOTE = "Completed, story points and hours count within the period. Open and overdue are as of today. On time is the share of completed tasks finished by their due date.";

interface Context {
  organization: string;
  currency: string;
  members: Member[];
  projects: Project[];
  project: Project | undefined;
  /** Whether `projects` are all of the organization's, or only those of the reader */
  everyProject: boolean;
  period: Period;
  by: string;
}

export function toReportFile(report: Report, c: Context): ReportFile {
  const now = new Date();
  const projectOf = new Map(c.projects.map((p) => [p.id, p]));
  const nameOf = new Map(c.members.map((m) => [m.id, m.name]));
  const period = PERIODS.find((p) => p.id === c.period)!.label;
  const { totals } = report;
  const scope = c.project?.name ?? (c.everyProject ? "All projects" : `The projects of ${c.by}`);
  return {
    name: `${slug(c.project?.name ?? c.organization)}-report-${format(now, "yyyy-MM-dd")}`,
    title: c.project ? `${c.project.name} report` : "Projects report",
    currency: c.currency,
    facts: [
      ["Organization", c.organization],
      ["Projects", scope],
      ["Period", report.from ? `${period} (from ${fmtDate(report.from, "d MMM yyyy")})` : period],
      ["Created", `${format(now, "d MMM yyyy, HH:mm")} by ${c.by}`],
    ],
    summary: [
      ["Tasks completed", totals.completed, "number"],
      ["Finished on time", totals.onTime, "percent"],
      ["Open tasks", totals.open, "number"],
      ["Overdue tasks", totals.overdue, "number"],
      ["Hours logged", totals.hours, "hours"],
    ],
    tables: [
      {
        title: "Projects",
        note: "As of today, whatever the period.",
        columns: [
          { label: "Project", kind: "text", width: 26 },
          { label: "Manager", kind: "text", width: 20 },
          { label: "Status", kind: "text", width: 12 },
          { label: "Due", kind: "date", width: 15 },
          { label: "Tasks", kind: "number", width: 8 },
          { label: "Done", kind: "number", width: 8 },
          { label: "Progress", kind: "percent", width: 12 },
          { label: "Overdue", kind: "number", width: 10 },
          { label: "Estimated h", kind: "hours", width: 14 },
          { label: "Logged h", kind: "hours", width: 12 },
          { label: "Budget", kind: "money", width: 14 },
          { label: "Spent", kind: "money", width: 14 },
          { label: "Health", kind: "text", width: 11 },
        ],
        rows: report.projects.map((r) => [
          r.project.name,
          r.manager?.name ?? "",
          projectStatusMeta(r.project.status).label,
          r.project.dueDate,
          r.tasks,
          r.done,
          r.progress,
          r.overdue,
          r.estimate,
          r.logged,
          r.project.budget,
          r.spent,
          r.health,
        ]),
      },
      {
        title: "Staff by project",
        note: STAFF_NOTE,
        columns: [{ label: "Project", kind: "text", width: 28 }, ...STAFF_COLUMNS],
        rows: report.staffByProject.flatMap(({ project, staff }) => staff.map((r) => [project.name, ...staffCells(r)])),
      },
      ...(report.projects.length > 1 ? [{ title: "Staff overall", note: STAFF_NOTE, columns: STAFF_COLUMNS, rows: report.staff.map(staffCells) }] : []),
      {
        title: "Tasks",
        note: report.from ? "Open tasks, and those completed within the period." : undefined,
        columns: [
          { label: "Key", kind: "text", width: 10 },
          { label: "Title", kind: "text", width: 42 },
          { label: "Project", kind: "text", width: 24 },
          { label: "Status", kind: "text", width: 13 },
          { label: "Priority", kind: "text", width: 10 },
          { label: "Assignee", kind: "text", width: 20 },
          { label: "Start", kind: "date", width: 13 },
          { label: "Due", kind: "date", width: 13 },
          { label: "Completed", kind: "date", width: 13 },
          { label: "Estimate h", kind: "hours", width: 13 },
        ],
        rows: report.tasks.map((t) => {
          const project = projectOf.get(t.projectId);
          return [
            `${project?.key ?? "?"}-${t.number}`,
            t.title,
            project?.name ?? "",
            statusLabel(t.status),
            priorityMeta(t.priority).label,
            (t.assigneeId && nameOf.get(t.assigneeId)) || "Unassigned",
            t.startDate,
            t.dueDate,
            t.completedAt ? format(new Date(t.completedAt), "yyyy-MM-dd") : null,
            t.estimateHours,
          ];
        }),
      },
    ],
  };
}

const slug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "projects";
