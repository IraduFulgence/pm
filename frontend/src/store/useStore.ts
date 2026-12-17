"use client";

import { subDays } from "date-fns";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { blockingPhase, createPhases, methodologyOf, sumPoints } from "@/lib/methodology";
import { canManageMember, canManageProject, canViewProject, canWorkOnTask, isAdmin, isManager, isSuperAdmin } from "@/lib/permissions";
import { atLimit, planOf } from "@/lib/plans";
import { SUPER_ADMIN, createSeed, type SeedData } from "@/lib/seed";
import type {
  Activity,
  Comment,
  Expense,
  ID,
  Member,
  Milestone,
  Organization,
  Phase,
  Project,
  Risk,
  Role,
  Settings,
  Sprint,
  Task,
  TaskStatus,
  TimeEntry,
  WidgetId,
} from "@/lib/types";
import { daysUntil, parseDate, statusLabel, toISODate, uid } from "@/lib/utils";
import { useUI } from "./useUI";

export const DEFAULT_WIDGETS: WidgetId[] = ["stats", "myTasks", "statusChart", "upcoming", "projects", "workload", "risks", "activity"];

const defaultSettings: Settings = {
  workspaceName: "PMK Workspace",
  currentUserId: "", // set from the session, see useAuth
  activeOrgId: null,
  theme: "system",
  currency: "EUR",
  weekStartsOn: 1,
  dashboardWidgets: DEFAULT_WIDGETS,
  hiddenWidgets: [],
};

export interface RunningTimer {
  taskId: ID;
  startedAt: string;
}

type NewTask = Partial<Omit<Task, "id" | "number" | "createdAt" | "order">> & { title: string; projectId: ID };

interface State extends SeedData {
  seeded: boolean;
  settings: Settings;
  timer: RunningTimer | null;

  // lifecycle
  seed: () => void;
  resetDemo: () => void;
  clearAll: () => void;
  /** Replace the open organization's data with an exported file. Throws if the file can't be used. */
  importOrg: (data: unknown) => void;

  // organizations (super admin)
  addOrganization: (o: Pick<Organization, "name" | "plan" | "currency"> & { adminName: string; adminEmail: string }) => void;
  updateOrganization: (id: ID, patch: Partial<Pick<Organization, "name" | "plan" | "status">>) => void;
  /** Open an organization's workspace, or go back to the platform with null. */
  openOrganization: (id: ID | null) => void;

  // projects
  addProject: (p: Omit<Project, "id" | "orgId" | "createdAt">) => ID;
  updateProject: (id: ID, patch: Partial<Project>) => void;
  deleteProject: (id: ID) => void;

  // tasks
  /** Returns the new task's id, or null if its phase doesn't allow it. */
  addTask: (t: NewTask) => ID | null;
  updateTask: (id: ID, patch: Partial<Task>) => void;
  deleteTask: (id: ID) => void;
  /** Move a task into `status`, placed between `prevId` and `nextId` (either can be null). */
  moveTask: (id: ID, status: TaskStatus, prevId: ID | null, nextId: ID | null) => void;
  addSubtask: (taskId: ID, title: string) => void;
  toggleSubtask: (taskId: ID, subtaskId: ID) => void;
  deleteSubtask: (taskId: ID, subtaskId: ID) => void;
  addComment: (taskId: ID, body: string) => void;

  // milestones
  addMilestone: (m: Omit<Milestone, "id">) => void;
  updateMilestone: (id: ID, patch: Partial<Milestone>) => void;
  deleteMilestone: (id: ID) => void;

  // sprints
  addSprint: (s: Pick<Sprint, "projectId" | "name" | "goal" | "startDate" | "endDate">) => void;
  updateSprint: (id: ID, patch: Partial<Pick<Sprint, "name" | "goal" | "startDate" | "endDate">>) => void;
  deleteSprint: (id: ID) => void;
  startSprint: (id: ID) => void;
  /** Finish a sprint; unfinished tasks go to another sprint, or to the backlog with null. */
  completeSprint: (id: ID, moveTo: ID | null) => void;

  // phases
  addPhase: (p: Pick<Phase, "projectId" | "name" | "deliverable" | "startDate" | "dueDate">) => void;
  updatePhase: (id: ID, patch: Partial<Pick<Phase, "name" | "deliverable" | "startDate" | "dueDate">>) => void;
  deletePhase: (id: ID) => void;
  approvePhase: (id: ID) => void;
  reopenPhase: (id: ID) => void;

  // time
  addTimeEntry: (e: Omit<TimeEntry, "id">) => void;
  deleteTimeEntry: (id: ID) => void;
  startTimer: (taskId: ID) => void;
  stopTimer: () => void;

  // budget
  addExpense: (e: Omit<Expense, "id">) => void;
  deleteExpense: (id: ID) => void;

  // risks
  addRisk: (r: Omit<Risk, "id" | "createdAt">) => void;
  updateRisk: (id: ID, patch: Partial<Risk>) => void;
  deleteRisk: (id: ID) => void;

  // team
  addMember: (m: Omit<Member, "id">) => void;
  updateMember: (id: ID, patch: Partial<Member>) => void;
  deleteMember: (id: ID) => void;

  // settings
  setCurrentUser: (id: ID) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setWidgetOrder: (ids: WidgetId[]) => void;
  toggleWidget: (id: WidgetId) => void;
}

const empty: SeedData = {
  organizations: [],
  members: [],
  projects: [],
  tasks: [],
  milestones: [],
  sprints: [],
  phases: [],
  timeEntries: [],
  expenses: [],
  risks: [],
  activities: [],
  nextTaskNumber: 1,
};

const ROLE_IDS: Role[] = ["super_admin", "admin", "project_manager", "staff"];
const OLD_ROLES: Record<string, Role> = { Admin: "admin", "Project Manager": "project_manager", Member: "staff", Viewer: "staff" };

/**
 * Fill in what older saves and exports don't have: current roles, organizations, methodologies.
 * Anything without an organization is placed in `orgId`.
 */
function upgradeData(data: Partial<SeedData>, orgId: ID): SeedData {
  return {
    ...empty,
    ...data,
    members: (data.members ?? []).map((m) => {
      const role = ROLE_IDS.find((r) => r === m.role) ?? OLD_ROLES[m.role] ?? "staff";
      return { ...m, role, orgId: role === "super_admin" ? null : (m.orgId ?? orgId) };
    }),
    projects: (data.projects ?? []).map((p) => ({ ...p, orgId: p.orgId ?? orgId, methodology: p.methodology ?? "kanban", wipLimits: p.wipLimits ?? {} })),
    tasks: (data.tasks ?? []).map((t) => ({ ...t, type: t.type ?? "task", storyPoints: t.storyPoints ?? null, sprintId: t.sprintId ?? null, phaseId: t.phaseId ?? null })),
  };
}

type ProjectData = Pick<SeedData, "projects" | "tasks" | "milestones" | "sprints" | "phases" | "timeEntries" | "expenses" | "risks" | "activities">;

/** Keep only the projects that pass `keep`, with everything that belongs to them. */
function filterProjects(s: ProjectData, keep: (p: Project) => boolean): ProjectData {
  const projects = s.projects.filter(keep);
  const ids = new Set(projects.map((p) => p.id));
  const inside = (x: { projectId: ID | null }) => !!x.projectId && ids.has(x.projectId);
  const tasks = s.tasks.filter(inside);
  const taskIds = new Set(tasks.map((t) => t.id));
  return {
    projects,
    tasks,
    milestones: s.milestones.filter(inside),
    sprints: s.sprints.filter(inside),
    phases: s.phases.filter(inside),
    timeEntries: s.timeEntries.filter((e) => taskIds.has(e.taskId)),
    expenses: s.expenses.filter(inside),
    risks: s.risks.filter(inside),
    activities: s.activities.filter(inside),
  };
}

const currentMember = (s: State) => s.members.find((m) => m.id === s.settings.currentUserId);

/** The organization on screen: the user's own, or the one a super admin has opened. */
export function currentOrg(s: State): Organization | undefined {
  const user = currentMember(s);
  const id = isSuperAdmin(user) ? s.settings.activeOrgId : user?.orgId;
  return s.organizations.find((o) => o.id === id);
}

/** Sign-in uses the email alone, so it has to be unique across all organizations. */
export const emailTaken = (email: string, exceptId?: ID) =>
  useWorkspace.getState().members.some((m) => m.id !== exceptId && m.email.trim().toLowerCase() === email.trim().toLowerCase());

/** The whole platform, unfiltered. For sign-in and the super admin console; everything else uses `useStore`. */
export const useWorkspace = create<State>()(
  persist(
    (set, get) => {
      const log = (message: string, projectId: ID | null = null): Activity => ({
        id: uid("a"),
        memberId: get().settings.currentUserId,
        projectId,
        message,
        at: new Date().toISOString(),
      });
      const taskKey = (t: Task) => `${get().projects.find((p) => p.id === t.projectId)?.key ?? "TASK"}-${t.number}`;
      const me = () => currentMember(get());
      const org = () => currentOrg(get());
      const superAdmin = () => isSuperAdmin(me());
      const notify = (message: string) => useUI.getState().notify(message);
      const projectOf = (id: ID | undefined) => get().projects.find((p) => p.id === id);
      const admin = () => isAdmin(me());
      const manages = (projectId: ID | undefined) => canManageProject(me(), projectOf(projectId));
      const worksOn = (taskId: ID) => {
        const t = get().tasks.find((x) => x.id === taskId);
        return !!t && canWorkOnTask(me(), t, projectOf(t.projectId));
      };
      /** Why the phase rules forbid this version of a task, if they do. */
      const phaseProblem = (next: Task, before?: Task) => {
        const phase = get().phases.find((p) => p.id === next.phaseId);
        if (!phase || !methodologyOf(projectOf(next.projectId)).phases) return null;
        const moved = before?.phaseId !== next.phaseId;
        if (phase.approvedAt && (moved || (next.status !== before?.status && next.status !== "done"))) return `“${phase.name}” is already approved. Reopen the phase to change its tasks.`;
        const blocker = blockingPhase(phase, get().phases);
        const started = !["backlog", "todo"].includes(next.status);
        if (blocker && started && (moved || next.status !== before?.status)) return `“${phase.name}” can't start until “${blocker.name}” is approved.`;
        return null;
      };
      const pushActivity = (a: Activity) => set((s) => ({ activities: [a, ...s.activities].slice(0, 200) }));

      return {
        ...empty,
        seeded: false,
        settings: defaultSettings,
        timer: null,

        seed: () => set({ ...createSeed(), seeded: true }),
        resetDemo: () => superAdmin() && set({ ...createSeed(), seeded: true, timer: null, settings: { ...get().settings, activeOrgId: null, dashboardWidgets: DEFAULT_WIDGETS, hiddenWidgets: [] } }),
        // Members stay, because they are also the login accounts
        clearAll: () => {
          const orgId = org()?.id;
          if (admin() && orgId) set((s) => ({ ...filterProjects(s, (p) => p.orgId !== orgId), timer: null }));
        },
        importOrg: (data) => {
          const target = org();
          const file = data as Partial<SeedData> & { settings?: Partial<Settings> };
          if (!admin() || !target) return;
          if (!Array.isArray(file?.tasks) || !Array.isArray(file.projects)) throw new Error("This isn't a PMK export.");
          const s = get();
          const upgraded = upgradeData(file, target.id);
          const projects = upgraded.projects.map((p) => ({ ...p, orgId: target.id }));
          // You stay signed in as yourself, whatever the file says about you
          const keep = me()?.orgId === target.id ? [me()!] : [];
          const members = [...keep, ...upgraded.members.filter((m) => m.role !== "super_admin" && m.id !== me()?.id).map((m) => ({ ...m, orgId: target.id }))];
          const rest = filterProjects(s, (p) => p.orgId !== target.id);
          const otherMembers = s.members.filter((m) => m.orgId !== target.id);
          const taken = new Set([...rest.projects, ...rest.tasks, ...otherMembers].map((x) => x.id));
          const emails = new Set(otherMembers.map((m) => m.email.toLowerCase()));
          if ([...projects, ...upgraded.tasks, ...members].some((x) => taken.has(x.id)) || members.some((m) => emails.has(m.email.toLowerCase())))
            throw new Error("This file contains data that belongs to another organization.");
          const plan = planOf(target.plan);
          if ((plan.seats !== null && members.length > plan.seats) || (plan.projects !== null && projects.length > plan.projects))
            throw new Error(`This file is larger than the ${plan.label} plan allows.`);
          const own = filterProjects({ ...upgraded, projects }, () => true);
          const merged = Object.fromEntries((Object.keys(own) as (keyof ProjectData)[]).map((k) => [k, [...own[k], ...rest[k]]])) as unknown as ProjectData;
          const { currency = target.currency, weekStartsOn = target.weekStartsOn } = file.settings ?? {};
          set({
            ...merged,
            members: [...otherMembers, ...members],
            organizations: s.organizations.map((o) => (o.id === target.id ? { ...o, currency, weekStartsOn } : o)),
            nextTaskNumber: Math.max(s.nextTaskNumber, ...own.tasks.map((t) => t.number + 1)),
            timer: null,
          });
        },

        // ---------- organizations ----------
        addOrganization: ({ adminName, adminEmail, ...o }) => {
          if (!superAdmin() || emailTaken(adminEmail)) return;
          const id = uid("o");
          const first: Member = { id: uid("m"), orgId: id, name: adminName, email: adminEmail, role: "admin", title: "Administrator", color: "#6366f1", capacityHours: 40 };
          set((s) => ({
            organizations: [...s.organizations, { ...o, id, status: "active", weekStartsOn: 1, createdAt: new Date().toISOString() }],
            members: [...s.members, first],
          }));
        },
        updateOrganization: (id, patch) => superAdmin() && set((s) => ({ organizations: s.organizations.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
        openOrganization: (id) => {
          if (!superAdmin()) return;
          useUI.getState().reset();
          set((s) => ({ settings: { ...s.settings, activeOrgId: id } }));
        },

        // ---------- projects ----------
        addProject: (p) => {
          const target = org();
          if (!admin() || !target) throw new Error("Only admins can create projects");
          if (atLimit(get().projects.filter((x) => x.orgId === target.id).length, planOf(target.plan).projects)) throw new Error("The plan's project limit is reached");
          const id = uid("p");
          const project: Project = { ...p, id, orgId: target.id, createdAt: new Date().toISOString() };
          set((s) => ({
            projects: [...s.projects, project],
            phases: methodologyOf(project).phases ? [...s.phases, ...createPhases(project)] : s.phases,
          }));
          pushActivity(log(`created project “${p.name}”`, id));
          return id;
        },
        updateProject: (id, patch) => {
          if (!manages(id)) return;
          // Choosing the project manager is up to admins
          const allowed = admin() ? patch : { ...patch, ownerId: projectOf(id)!.ownerId };
          set((s) => {
            const next = { ...projectOf(id)!, ...allowed };
            // Give a project that switches to phases the standard set to start from
            const needsPhases = methodologyOf(next).phases && !s.phases.some((p) => p.projectId === id);
            return { projects: s.projects.map((p) => (p.id === id ? next : p)), phases: needsPhases ? [...s.phases, ...createPhases(next)] : s.phases };
          });
        },
        deleteProject: (id) =>
          manages(id) &&
          admin() &&
          set((s) => {
            const rest = filterProjects(s, (p) => p.id !== id);
            return { ...rest, timer: rest.tasks.some((t) => t.id === s.timer?.taskId) ? s.timer : null };
          }),

        // ---------- tasks ----------
        addTask: (t) => {
          if (!manages(t.projectId)) throw new Error("You can't add tasks to this project");
          const id = uid("t");
          const s = get();
          const status = t.status ?? "todo";
          const maxOrder = Math.max(0, ...s.tasks.filter((x) => x.status === status).map((x) => x.order));
          const task: Task = {
            description: "",
            priority: "medium",
            assigneeId: null,
            startDate: null,
            dueDate: null,
            estimateHours: 0,
            labels: [],
            subtasks: [],
            comments: [],
            milestoneId: null,
            type: "task",
            storyPoints: null,
            sprintId: null,
            phaseId: null,
            completedAt: status === "done" ? new Date().toISOString() : null,
            ...t,
            status,
            id,
            number: s.nextTaskNumber,
            order: maxOrder + 1000,
            createdAt: new Date().toISOString(),
          };
          if (task.sprintId && task.status === "backlog") task.status = "todo";
          const problem = phaseProblem(task);
          if (problem) {
            notify(problem);
            return null;
          }
          set((st) => ({ tasks: [...st.tasks, task], nextTaskNumber: st.nextTaskNumber + 1 }));
          pushActivity(log(`created ${taskKey(task)} “${task.title}”`, task.projectId));
          return id;
        },
        updateTask: (id, patch) => {
          const before = get().tasks.find((t) => t.id === id);
          if (!before || !worksOn(id)) return;
          // Staff move their tasks along; everything else about a task is the manager's call
          if (!manages(before.projectId)) patch = { status: patch.status ?? before.status, order: patch.order ?? before.order };
          if (patch.projectId && !manages(patch.projectId)) return;
          const next: Task = { ...before, ...patch };
          if (next.projectId !== before.projectId) Object.assign(next, { milestoneId: null, sprintId: null, phaseId: null });
          // A sprint has no backlog column: planning a task readies it, sending it back unplans it
          if (next.sprintId && next.status === "backlog") {
            if (next.sprintId !== before.sprintId) next.status = "todo";
            else if (manages(before.projectId)) next.sprintId = null;
            else return notify("Only a project manager can take a task out of the sprint.");
          }
          const problem = phaseProblem(next, before);
          if (problem) return notify(problem);
          const project = projectOf(next.projectId);
          const limit = methodologyOf(project).wip ? project?.wipLimits[next.status] : undefined;
          if (limit && next.status !== before.status && get().tasks.filter((t) => t.projectId === next.projectId && t.status === next.status).length >= limit)
            notify(`${statusLabel(next.status)} is over its limit of ${limit}. Finish something before starting more.`);
          if (patch.status && patch.status !== before.status) {
            next.completedAt = patch.status === "done" ? new Date().toISOString() : null;
            pushActivity(log(`moved ${taskKey(before)} “${before.title}” to ${statusLabel(patch.status)}`, before.projectId));
          }
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? next : t)) }));
        },
        deleteTask: (id) =>
          manages(get().tasks.find((t) => t.id === id)?.projectId) &&
          set((s) => ({
            tasks: s.tasks.filter((t) => t.id !== id),
            timeEntries: s.timeEntries.filter((e) => e.taskId !== id),
            timer: s.timer?.taskId === id ? null : s.timer,
          })),
        moveTask: (id, status, prevId, nextId) => {
          const tasks = get().tasks;
          const prev = prevId ? tasks.find((t) => t.id === prevId) : undefined;
          const next = nextId ? tasks.find((t) => t.id === nextId) : undefined;
          let order: number;
          if (prev && next) order = (prev.order + next.order) / 2;
          else if (prev) order = prev.order + 1000;
          else if (next) order = next.order - 1000;
          else order = 1000;
          get().updateTask(id, { status, order });
        },
        addSubtask: (taskId, title) =>
          worksOn(taskId) &&
          set((s) => ({
            tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: [...t.subtasks, { id: uid("st"), title, done: false }] } : t)),
          })),
        toggleSubtask: (taskId, subtaskId) =>
          worksOn(taskId) &&
          set((s) => ({
            tasks: s.tasks.map((t) =>
              t.id === taskId ? { ...t, subtasks: t.subtasks.map((st) => (st.id === subtaskId ? { ...st, done: !st.done } : st)) } : t,
            ),
          })),
        deleteSubtask: (taskId, subtaskId) =>
          worksOn(taskId) &&
          set((s) => ({
            tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: t.subtasks.filter((st) => st.id !== subtaskId) } : t)),
          })),
        addComment: (taskId, body) => {
          if (!worksOn(taskId)) return;
          const c: Comment = { id: uid("c"), authorId: get().settings.currentUserId, body, createdAt: new Date().toISOString() };
          const task = get().tasks.find((t) => t.id === taskId);
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, comments: [...t.comments, c] } : t)) }));
          if (task) pushActivity(log(`commented on ${taskKey(task)} “${task.title}”`, task.projectId));
        },

        // ---------- milestones ----------
        addMilestone: (m) => {
          if (!manages(m.projectId)) return;
          set((s) => ({ milestones: [...s.milestones, { ...m, id: uid("ms") }] }));
          pushActivity(log(`added milestone “${m.title}”`, m.projectId));
        },
        updateMilestone: (id, patch) => manages(get().milestones.find((m) => m.id === id)?.projectId) && set((s) => ({ milestones: s.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
        deleteMilestone: (id) =>
          manages(get().milestones.find((m) => m.id === id)?.projectId) &&
          set((s) => ({
            milestones: s.milestones.filter((m) => m.id !== id),
            tasks: s.tasks.map((t) => (t.milestoneId === id ? { ...t, milestoneId: null } : t)),
          })),

        // ---------- sprints ----------
        addSprint: (sp) => manages(sp.projectId) && set((s) => ({ sprints: [...s.sprints, { ...sp, id: uid("s"), status: "planned", committedPoints: 0, completedPoints: 0 }] })),
        updateSprint: (id, patch) => manages(get().sprints.find((x) => x.id === id)?.projectId) && set((s) => ({ sprints: s.sprints.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
        deleteSprint: (id) => {
          const sprint = get().sprints.find((x) => x.id === id);
          if (sprint?.status !== "planned" || !manages(sprint.projectId)) return;
          set((s) => ({ sprints: s.sprints.filter((x) => x.id !== id), tasks: s.tasks.map((t) => (t.sprintId === id ? { ...t, sprintId: null } : t)) }));
        },
        startSprint: (id) => {
          const sprint = get().sprints.find((x) => x.id === id);
          if (sprint?.status !== "planned" || !manages(sprint.projectId)) return;
          if (get().sprints.some((x) => x.projectId === sprint.projectId && x.status === "active")) return notify("Complete the active sprint before starting the next one.");
          // Started ahead of plan: begin today and keep the length
          const early = Math.max(0, daysUntil(sprint.startDate) ?? 0);
          const shift = (date: string) => toISODate(subDays(parseDate(date)!, early));
          const dates = { startDate: shift(sprint.startDate), endDate: shift(sprint.endDate) };
          set((s) => ({ sprints: s.sprints.map((x) => (x.id === id ? { ...x, ...dates, status: "active" } : x)) }));
          pushActivity(log(`started ${sprint.name}`, sprint.projectId));
        },
        completeSprint: (id, moveTo) => {
          const sprint = get().sprints.find((x) => x.id === id);
          if (sprint?.status !== "active" || !manages(sprint.projectId)) return;
          const tasks = get().tasks.filter((t) => t.sprintId === id);
          const done = sumPoints(tasks.filter((t) => t.status === "done"));
          set((s) => ({
            sprints: s.sprints.map((x) => (x.id === id ? { ...x, status: "completed", committedPoints: sumPoints(tasks), completedPoints: done } : x)),
            tasks: s.tasks.map((t) => (t.sprintId === id && t.status !== "done" ? { ...t, sprintId: moveTo } : t)),
          }));
          pushActivity(log(`completed ${sprint.name} with ${done} points`, sprint.projectId));
        },

        // ---------- phases ----------
        addPhase: (p) =>
          manages(p.projectId) &&
          set((s) => ({
            phases: [...s.phases, { ...p, id: uid("ph"), order: Math.max(0, ...s.phases.filter((x) => x.projectId === p.projectId).map((x) => x.order)) + 1, approvedAt: null, approvedById: null }],
          })),
        updatePhase: (id, patch) => manages(get().phases.find((p) => p.id === id)?.projectId) && set((s) => ({ phases: s.phases.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
        deletePhase: (id) => {
          const phase = get().phases.find((p) => p.id === id);
          if (!phase || phase.approvedAt || !manages(phase.projectId)) return;
          set((s) => ({ phases: s.phases.filter((p) => p.id !== id), tasks: s.tasks.map((t) => (t.phaseId === id ? { ...t, phaseId: null } : t)) }));
        },
        approvePhase: (id) => {
          const phase = get().phases.find((p) => p.id === id);
          if (!phase || phase.approvedAt || !manages(phase.projectId)) return;
          if (blockingPhase(phase, get().phases) || get().tasks.some((t) => t.phaseId === id && t.status !== "done")) return notify("Finish every task and approve the earlier phases first.");
          set((s) => ({ phases: s.phases.map((p) => (p.id === id ? { ...p, approvedAt: new Date().toISOString(), approvedById: s.settings.currentUserId } : p)) }));
          pushActivity(log(`approved phase “${phase.name}”`, phase.projectId));
        },
        reopenPhase: (id) => {
          const phase = get().phases.find((p) => p.id === id);
          if (!phase?.approvedAt || !manages(phase.projectId)) return;
          const later = get().phases.filter((p) => p.projectId === phase.projectId && p.order > phase.order);
          const laterIds = new Set(later.map((p) => p.id));
          if (later.some((p) => p.approvedAt) || get().tasks.some((t) => t.phaseId && laterIds.has(t.phaseId) && !["backlog", "todo"].includes(t.status)))
            return notify("A later phase has already started, so this one can't be reopened.");
          set((s) => ({ phases: s.phases.map((p) => (p.id === id ? { ...p, approvedAt: null, approvedById: null } : p)) }));
          pushActivity(log(`reopened phase “${phase.name}”`, phase.projectId));
        },

        // ---------- time ----------
        addTimeEntry: (e) => {
          if (!worksOn(e.taskId)) return;
          if (!isManager(me())) e = { ...e, memberId: get().settings.currentUserId };
          set((s) => ({ timeEntries: [{ ...e, id: uid("te") }, ...s.timeEntries] }));
          const task = get().tasks.find((t) => t.id === e.taskId);
          if (task) pushActivity(log(`logged ${e.hours}h on ${taskKey(task)} “${task.title}”`, task.projectId));
        },
        deleteTimeEntry: (id) => {
          const entry = get().timeEntries.find((e) => e.id === id);
          const projectId = get().tasks.find((t) => t.id === entry?.taskId)?.projectId;
          if (entry?.memberId !== get().settings.currentUserId && !manages(projectId)) return;
          set((s) => ({ timeEntries: s.timeEntries.filter((e) => e.id !== id) }));
        },
        startTimer: (taskId) => {
          if (!worksOn(taskId)) return;
          if (get().timer) get().stopTimer();
          set({ timer: { taskId, startedAt: new Date().toISOString() } });
        },
        stopTimer: () => {
          const timer = get().timer;
          if (!timer) return;
          const hours = Math.max(0.05, (Date.now() - new Date(timer.startedAt).getTime()) / 36e5);
          set({ timer: null });
          get().addTimeEntry({
            taskId: timer.taskId,
            memberId: get().settings.currentUserId,
            date: toISODate(new Date()),
            hours: Math.round(hours * 100) / 100,
            note: "Timer",
            billable: true,
          });
        },

        // ---------- budget ----------
        addExpense: (e) => manages(e.projectId) && set((s) => ({ expenses: [{ ...e, id: uid("e") }, ...s.expenses] })),
        deleteExpense: (id) => manages(get().expenses.find((e) => e.id === id)?.projectId) && set((s) => ({ expenses: s.expenses.filter((e) => e.id !== id) })),

        // ---------- risks ----------
        addRisk: (r) => {
          if (!manages(r.projectId)) return;
          set((s) => ({ risks: [{ ...r, id: uid("r"), createdAt: new Date().toISOString() }, ...s.risks] }));
          pushActivity(log(`logged ${r.kind} “${r.title}”`, r.projectId));
        },
        updateRisk: (id, patch) => manages(get().risks.find((r) => r.id === id)?.projectId) && set((s) => ({ risks: s.risks.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
        deleteRisk: (id) => manages(get().risks.find((r) => r.id === id)?.projectId) && set((s) => ({ risks: s.risks.filter((r) => r.id !== id) })),

        // ---------- team ----------
        addMember: (m) => {
          const member = { ...m, id: uid("m") };
          const target = get().organizations.find((o) => o.id === m.orgId);
          if ((m.role === "super_admin") !== (m.orgId === null) || (m.orgId && !target) || emailTaken(m.email)) return;
          if (target && atLimit(get().members.filter((x) => x.orgId === target.id).length, planOf(target.plan).seats)) return;
          if (canManageMember(me(), member)) set((s) => ({ members: [...s.members, member] }));
        },
        updateMember: (id, patch) => {
          const before = get().members.find((m) => m.id === id);
          if (!before) return;
          // Nobody changes their own role, so an admin can't lock themselves out
          const next = { ...before, ...patch, role: id === me()?.id ? before.role : (patch.role ?? before.role), orgId: before.orgId };
          if ((next.role === "super_admin") !== (next.orgId === null)) return;
          if (!canManageMember(me(), before) || !canManageMember(me(), next)) return;
          set((s) => ({ members: s.members.map((m) => (m.id === id ? next : m)) }));
        },
        deleteMember: (id) => {
          const member = get().members.find((m) => m.id === id);
          if (!member || id === me()?.id || !canManageMember(me(), member)) return;
          set((s) => ({
            members: s.members.filter((m) => m.id !== id),
            tasks: s.tasks.map((t) => (t.assigneeId === id ? { ...t, assigneeId: null } : t)),
            projects: s.projects.map((p) => ({ ...p, memberIds: p.memberIds.filter((x) => x !== id) })),
          }));
        },

        // ---------- settings ----------
        setCurrentUser: (id) => set((s) => ({ settings: { ...s.settings, currentUserId: id, activeOrgId: null } })),
        updateSettings: (patch) =>
          set((s) => {
            // Appearance and dashboard layout are personal; the rest belongs to the organization
            const { workspaceName, currency, weekStartsOn, theme = s.settings.theme, dashboardWidgets = s.settings.dashboardWidgets, hiddenWidgets = s.settings.hiddenWidgets } = patch;
            const orgId = admin() ? org()?.id : undefined;
            return {
              settings: { ...s.settings, theme, dashboardWidgets, hiddenWidgets },
              organizations: s.organizations.map((o) =>
                o.id === orgId ? { ...o, name: workspaceName ?? o.name, currency: currency ?? o.currency, weekStartsOn: weekStartsOn ?? o.weekStartsOn } : o,
              ),
            };
          }),
        setWidgetOrder: (ids) => set((s) => ({ settings: { ...s.settings, dashboardWidgets: ids } })),
        toggleWidget: (id) =>
          set((s) => {
            const hidden = s.settings.hiddenWidgets.includes(id)
              ? s.settings.hiddenWidgets.filter((w) => w !== id)
              : [...s.settings.hiddenWidgets, id];
            return { settings: { ...s.settings, hiddenWidgets: hidden } };
          }),
      };
    },
    {
      name: "pmk-store",
      version: 3,
      migrate: (persisted, version) => {
        const saved = persisted as State;
        if (version >= 3) return saved;
        // Everything saved before organizations existed becomes the first organization
        const { workspaceName, currency, weekStartsOn } = { ...defaultSettings, ...saved.settings };
        const data = upgradeData(saved, "o1");
        return {
          ...saved,
          ...data,
          organizations: [{ id: "o1", name: workspaceName, plan: "business", status: "active", currency, weekStartsOn, createdAt: new Date().toISOString() }],
          members: data.members.some((m) => m.role === "super_admin") ? data.members : [SUPER_ADMIN, ...data.members],
          settings: { ...defaultSettings, ...saved.settings, activeOrgId: null },
        };
      },
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({
        organizations: s.organizations,
        members: s.members,
        projects: s.projects,
        tasks: s.tasks,
        milestones: s.milestones,
        sprints: s.sprints,
        phases: s.phases,
        timeEntries: s.timeEntries,
        expenses: s.expenses,
        risks: s.risks,
        activities: s.activities,
        nextTaskNumber: s.nextTaskNumber,
        seeded: s.seeded,
        settings: s.settings,
        timer: s.timer,
      }),
    },
  ),
);

/** What the signed-in user may see: one organization, and in it only their projects unless they are an admin. */
function scopeToUser(s: State): State {
  const user = currentMember(s);
  if (!user) return s;
  const org = currentOrg(s);
  const data = filterProjects(s, (p) => p.orgId === org?.id && canViewProject(user, p));
  return {
    ...s,
    ...data,
    ...(isManager(user) ? {} : { expenses: [], risks: [] }),
    organizations: org ? [org] : [],
    members: org ? s.members.filter((m) => m.orgId === org.id) : [],
    settings: org ? { ...s.settings, workspaceName: org.name, currency: org.currency, weekStartsOn: org.weekStartsOn } : s.settings,
  };
}

// One scoped copy per state, so selectors keep returning the same reference between renders
const scopedStates = new WeakMap<State, State>();
function scoped(s: State): State {
  let result = scopedStates.get(s);
  if (!result) scopedStates.set(s, (result = scopeToUser(s)));
  return result;
}

/**
 * Workspace data as the signed-in user may see it. Use this hook in components.
 * `useStore.getState()` is the full, unfiltered platform, the same as `useWorkspace`.
 */
export const useStore = Object.assign(
  function useStore<T = State>(selector: (s: State) => T = (s) => s as unknown as T): T {
    return useWorkspace((s) => selector(scoped(s)));
  },
  { getState: useWorkspace.getState, setState: useWorkspace.setState, persist: useWorkspace.persist },
);

// ---------- selectors / helpers ----------
export const useMember = (id: ID | null | undefined) => useStore((s) => (id ? s.members.find((m) => m.id === id) : undefined));
export const useProject = (id: ID | null | undefined) => useStore((s) => (id ? s.projects.find((p) => p.id === id) : undefined));

export function taskKeyOf(task: Task, projects: Project[]) {
  return `${projects.find((p) => p.id === task.projectId)?.key ?? "TASK"}-${task.number}`;
}

export function sortByOrder(a: Task, b: Task) {
  return a.order - b.order;
}
