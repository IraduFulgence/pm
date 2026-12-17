import { addDays, differenceInCalendarDays, eachDayOfInterval } from "date-fns";
import type { Methodology, Phase, Project, Sprint, Task, TaskStatus, TaskType } from "./types";
import { parseDate, toISODate, uid } from "./utils";

/** How a project is run. The flags decide which tools the project page shows. */
export const METHODOLOGIES: { id: Methodology; label: string; summary: string; sprints: boolean; phases: boolean; wip: boolean }[] = [
  { id: "scrum", label: "Scrum", summary: "Agile. Plan a backlog, work in fixed sprints, track velocity.", sprints: true, phases: false, wip: false },
  { id: "kanban", label: "Kanban", summary: "Agile. Continuous flow with limits on work in progress.", sprints: false, phases: false, wip: true },
  { id: "waterfall", label: "Waterfall", summary: "Phases in sequence. Each is approved before the next starts.", sprints: false, phases: true, wip: false },
  { id: "hybrid", label: "Hybrid", summary: "Approved phases at the top, sprints for the daily work.", sprints: true, phases: true, wip: false },
];

export const methodologyOf = (project: Pick<Project, "methodology"> | undefined) =>
  METHODOLOGIES.find((m) => m.id === project?.methodology) ?? METHODOLOGIES.find((m) => m.id === "kanban")!;

export const TASK_TYPES: { id: TaskType; label: string }[] = [
  { id: "story", label: "Story" },
  { id: "task", label: "Task" },
  { id: "bug", label: "Bug" },
];

export const POINTS = [1, 2, 3, 5, 8, 13, 21];
export const WIP_STATUSES: TaskStatus[] = ["todo", "in_progress", "review"];

/* ---------------- Phases ---------------- */
const PHASE_TEMPLATE: [name: string, deliverable: string][] = [
  ["Requirements", "Approved requirements"],
  ["Design", "Signed-off design"],
  ["Build", "Working product"],
  ["Testing", "Test report with no open blockers"],
  ["Launch", "Live product and handover"],
];

/** Standard phases spread evenly over the project's dates. */
export function createPhases(project: Pick<Project, "id" | "startDate" | "dueDate">): Phase[] {
  const start = parseDate(project.startDate) ?? new Date();
  const end = parseDate(project.dueDate) ?? addDays(start, 60);
  const n = PHASE_TEMPLATE.length;
  const days = Math.max(n, differenceInCalendarDays(end, start) + 1);
  const at = (i: number) => Math.floor((days * i) / n);
  return PHASE_TEMPLATE.map(([name, deliverable], i) => ({
    id: uid("ph"),
    projectId: project.id,
    name,
    deliverable,
    startDate: toISODate(addDays(start, at(i))),
    dueDate: toISODate(addDays(start, at(i + 1) - 1)),
    order: i + 1,
    approvedAt: null,
    approvedById: null,
  }));
}

export const phasesOf = (projectId: string, phases: Phase[]) => phases.filter((p) => p.projectId === projectId).sort((a, b) => a.order - b.order);

/** The phase that must be approved before this one can start, if any. */
export const blockingPhase = (phase: Phase, phases: Phase[]) => phasesOf(phase.projectId, phases).find((p) => p.order < phase.order && !p.approvedAt);

/* ---------------- Sprints ---------------- */
/** Sprint work is measured in story points, or in number of tasks while nothing is estimated. */
export function sizing(tasks: Task[]) {
  const estimated = tasks.some((t) => t.storyPoints);
  return { unit: estimated ? "points" : "tasks", of: (t: Task) => (estimated ? (t.storyPoints ?? 0) : 1) };
}

export const sumPoints = (tasks: Task[]) => tasks.reduce((a, t) => a + (t.storyPoints ?? 0), 0);

export const openSprints = (projectId: string, sprints: Sprint[]) =>
  sprints
    .filter((s) => s.projectId === projectId && s.status !== "completed")
    .sort((a, b) => Number(b.status === "active") - Number(a.status === "active") || a.startDate.localeCompare(b.startDate));

/** Work remaining at the end of each sprint day. `left` is null for days still to come. */
export function burndown(sprint: Sprint, tasks: Task[], today = toISODate(new Date())) {
  const { unit, of } = sizing(tasks);
  const total = tasks.reduce((a, t) => a + of(t), 0);
  const days = eachDayOfInterval({ start: parseDate(sprint.startDate)!, end: parseDate(sprint.endDate)! });
  return {
    unit,
    total,
    days: days.map((d, i) => {
      const iso = toISODate(d);
      const done = tasks.filter((t) => t.completedAt && toISODate(new Date(t.completedAt)) <= iso).reduce((a, t) => a + of(t), 0);
      return { date: iso, ideal: days.length > 1 ? total * (1 - i / (days.length - 1)) : 0, left: iso <= today ? total - done : null };
    }),
  };
}

/** Average points finished over the last three completed sprints. */
export function velocity(projectId: string, sprints: Sprint[]) {
  const last = sprints
    .filter((s) => s.projectId === projectId && s.status === "completed")
    .sort((a, b) => b.endDate.localeCompare(a.endDate))
    .slice(0, 3);
  return last.length ? last.reduce((a, s) => a + s.completedPoints, 0) / last.length : null;
}
