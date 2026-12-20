import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildReport, periodStart } from "./report";
import { cellText, toReportFile } from "./reportFile";
import type { Member, Project, Task, TimeEntry } from "./types";

const member = (id: string, name: string) => ({ id, name, title: "", role: "staff" }) as Member;
const project = (id: string, memberIds: string[]) =>
  ({ id, name: `Project ${id}`, key: id.toUpperCase(), ownerId: "ana", memberIds, status: "active", startDate: "2026-06-01", dueDate: "2026-12-31", budget: 1000 }) as Project;
const task = (id: string, projectId: string, rest: Partial<Task>) =>
  ({ id, number: 1, projectId, title: id, status: "todo", priority: "medium", assigneeId: null, startDate: null, dueDate: null, completedAt: null, estimateHours: 2, storyPoints: 3, ...rest }) as Task;
const entry = (taskId: string, memberId: string | null, date: string, hours: number) => ({ id: `${taskId}${date}`, taskId, memberId, date, hours }) as TimeEntry;

const done = (completedAt: string, dueDate: string | null) => ({ assigneeId: "ana", status: "done" as const, completedAt, dueDate });

const source = {
  members: [member("ana", "Ana"), member("bor", "Bor"), member("cene", "Cene")],
  projects: [project("a", ["ana", "bor"]), project("b", ["ana"])],
  tasks: [
    task("early", "a", done("2026-06-18T10:00:00", "2026-06-18")),
    task("late", "a", done("2026-06-17T10:00:00", "2026-06-16")),
    task("no-due", "a", done("2026-06-19T10:00:00", null)),
    task("old", "a", done("2026-01-10T10:00:00", "2026-01-31")),
    task("overdue", "a", { assigneeId: "ana", dueDate: "2026-06-01" }),
    task("other", "b", { assigneeId: "ana" }),
  ],
  timeEntries: [entry("early", "ana", "2026-06-18", 4), entry("old", "ana", "2026-01-10", 6), entry("late", null, "2026-06-17", 1), entry("other", "ana", "2026-06-18", 2)],
  expenses: [],
  risks: [],
};

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-06-20T12:00:00") }));
afterEach(() => void vi.useRealTimers());

it("counts today as a day of the period", () => {
  expect(periodStart("7")).toBe("2026-06-14");
  expect(periodStart("month")).toBe("2026-06-01");
  expect(periodStart("all")).toBeNull();
});

it("measures each person on one project, within the period", () => {
  const { staffByProject } = buildReport(source, "a", "30");
  expect(staffByProject).toHaveLength(1);
  const [ana, bor, former, ...rest] = staffByProject[0]!.staff;
  // "old" was completed before the period; "no-due" can't be on time or late
  expect(ana).toMatchObject({ assigned: 4, completed: 3, onTime: 50, open: 1, overdue: 1, points: 9, hours: 4 });
  // On the team without work: shown, with nothing to judge
  expect(bor).toMatchObject({ member: { id: "bor" }, assigned: 0, onTime: null, hours: 0 });
  expect(former).toMatchObject({ member: null, hours: 1 });
  expect(rest).toEqual([]); // Cene isn't on this project
});

it("adds up a person's work across projects", () => {
  const { staff, totals } = buildReport(source, null, "all");
  expect(staff[0]).toMatchObject({ assigned: 6, completed: 4, onTime: 67, hours: 12 });
  expect(totals).toMatchObject({ completed: 4, open: 2, hours: 13 });
});

it("keeps project figures as of today, whatever the period", () => {
  const [row] = buildReport(source, "a", "7").projects;
  expect(row).toMatchObject({ tasks: 5, done: 4, progress: 80, logged: 11, estimate: 10, overdue: 1, health: "Watch" });
});

it("turns into tables for the files", () => {
  const context = { organization: "Žiga & Co", currency: "EUR", members: source.members, projects: source.projects, period: "all" as const, everyProject: true, by: "Ana" };
  const all = toReportFile(buildReport(source, null, "all"), { ...context, project: undefined });
  expect(all.name).toBe("ziga-co-report-2026-06-20");
  expect(all.tables.map((t) => t.title)).toEqual(["Projects", "Staff by project", "Staff overall", "Tasks"]);
  for (const t of all.tables) for (const row of t.rows) expect(row).toHaveLength(t.columns.length);
  const one = toReportFile(buildReport(source, "a", "all"), { ...context, project: source.projects[0] });
  expect(one.tables.map((t) => t.title)).toEqual(["Projects", "Staff by project", "Tasks"]);
  expect(cellText(null, "percent", "EUR")).toBe("–");
  expect(cellText("2026-06-01", "date", "EUR")).toBe("1 Jun 2026");
});
