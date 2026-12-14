"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { createSeed, type SeedData } from "@/lib/seed";
import type {
  Activity,
  Comment,
  Expense,
  ID,
  Member,
  Milestone,
  Project,
  Risk,
  Settings,
  Task,
  TaskStatus,
  TimeEntry,
  WidgetId,
} from "@/lib/types";
import { statusLabel, toISODate, uid } from "@/lib/utils";

export const DEFAULT_WIDGETS: WidgetId[] = ["stats", "myTasks", "statusChart", "upcoming", "projects", "workload", "risks", "activity"];

const defaultSettings: Settings = {
  workspaceName: "PMK Workspace",
  currentUserId: "m2",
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

  // projects
  addProject: (p: Omit<Project, "id" | "createdAt">) => ID;
  updateProject: (id: ID, patch: Partial<Project>) => void;
  deleteProject: (id: ID) => void;

  // tasks
  addTask: (t: NewTask) => ID;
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
  updateSettings: (patch: Partial<Settings>) => void;
  setWidgetOrder: (ids: WidgetId[]) => void;
  toggleWidget: (id: WidgetId) => void;
}

const empty: SeedData = {
  members: [],
  projects: [],
  tasks: [],
  milestones: [],
  timeEntries: [],
  expenses: [],
  risks: [],
  activities: [],
  nextTaskNumber: 1,
};

export const useStore = create<State>()(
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
      const pushActivity = (a: Activity) => set((s) => ({ activities: [a, ...s.activities].slice(0, 200) }));

      return {
        ...empty,
        seeded: false,
        settings: defaultSettings,
        timer: null,

        seed: () => set({ ...createSeed(), seeded: true }),
        resetDemo: () => set({ ...createSeed(), seeded: true, timer: null, settings: { ...get().settings, dashboardWidgets: DEFAULT_WIDGETS, hiddenWidgets: [] } }),
        clearAll: () =>
          set((s) => ({
            ...empty,
            members: s.members.filter((m) => m.id === s.settings.currentUserId),
            seeded: true,
            timer: null,
          })),

        // ---------- projects ----------
        addProject: (p) => {
          const id = uid("p");
          set((s) => ({ projects: [...s.projects, { ...p, id, createdAt: new Date().toISOString() }] }));
          pushActivity(log(`created project “${p.name}”`, id));
          return id;
        },
        updateProject: (id, patch) => set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
        deleteProject: (id) =>
          set((s) => {
            const taskIds = new Set(s.tasks.filter((t) => t.projectId === id).map((t) => t.id));
            return {
              projects: s.projects.filter((p) => p.id !== id),
              tasks: s.tasks.filter((t) => t.projectId !== id),
              milestones: s.milestones.filter((m) => m.projectId !== id),
              expenses: s.expenses.filter((e) => e.projectId !== id),
              risks: s.risks.filter((r) => r.projectId !== id),
              timeEntries: s.timeEntries.filter((e) => !taskIds.has(e.taskId)),
              activities: s.activities.filter((a) => a.projectId !== id),
              timer: s.timer && taskIds.has(s.timer.taskId) ? null : s.timer,
            };
          }),

        // ---------- tasks ----------
        addTask: (t) => {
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
            completedAt: null,
            ...t,
            status,
            id,
            number: s.nextTaskNumber,
            order: maxOrder + 1000,
            createdAt: new Date().toISOString(),
          };
          set((st) => ({ tasks: [...st.tasks, task], nextTaskNumber: st.nextTaskNumber + 1 }));
          pushActivity(log(`created ${taskKey(task)} “${task.title}”`, task.projectId));
          return id;
        },
        updateTask: (id, patch) => {
          const before = get().tasks.find((t) => t.id === id);
          if (!before) return;
          const next: Task = { ...before, ...patch };
          if (patch.status && patch.status !== before.status) {
            next.completedAt = patch.status === "done" ? new Date().toISOString() : null;
            pushActivity(log(`moved ${taskKey(before)} “${before.title}” to ${statusLabel(patch.status)}`, before.projectId));
          }
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? next : t)) }));
        },
        deleteTask: (id) =>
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
          set((s) => ({
            tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: [...t.subtasks, { id: uid("st"), title, done: false }] } : t)),
          })),
        toggleSubtask: (taskId, subtaskId) =>
          set((s) => ({
            tasks: s.tasks.map((t) =>
              t.id === taskId ? { ...t, subtasks: t.subtasks.map((st) => (st.id === subtaskId ? { ...st, done: !st.done } : st)) } : t,
            ),
          })),
        deleteSubtask: (taskId, subtaskId) =>
          set((s) => ({
            tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: t.subtasks.filter((st) => st.id !== subtaskId) } : t)),
          })),
        addComment: (taskId, body) => {
          const c: Comment = { id: uid("c"), authorId: get().settings.currentUserId, body, createdAt: new Date().toISOString() };
          const task = get().tasks.find((t) => t.id === taskId);
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, comments: [...t.comments, c] } : t)) }));
          if (task) pushActivity(log(`commented on ${taskKey(task)} “${task.title}”`, task.projectId));
        },

        // ---------- milestones ----------
        addMilestone: (m) => {
          set((s) => ({ milestones: [...s.milestones, { ...m, id: uid("ms") }] }));
          pushActivity(log(`added milestone “${m.title}”`, m.projectId));
        },
        updateMilestone: (id, patch) => set((s) => ({ milestones: s.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
        deleteMilestone: (id) =>
          set((s) => ({
            milestones: s.milestones.filter((m) => m.id !== id),
            tasks: s.tasks.map((t) => (t.milestoneId === id ? { ...t, milestoneId: null } : t)),
          })),

        // ---------- time ----------
        addTimeEntry: (e) => {
          set((s) => ({ timeEntries: [{ ...e, id: uid("te") }, ...s.timeEntries] }));
          const task = get().tasks.find((t) => t.id === e.taskId);
          if (task) pushActivity(log(`logged ${e.hours}h on ${taskKey(task)} “${task.title}”`, task.projectId));
        },
        deleteTimeEntry: (id) => set((s) => ({ timeEntries: s.timeEntries.filter((e) => e.id !== id) })),
        startTimer: (taskId) => {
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
        addExpense: (e) => set((s) => ({ expenses: [{ ...e, id: uid("e") }, ...s.expenses] })),
        deleteExpense: (id) => set((s) => ({ expenses: s.expenses.filter((e) => e.id !== id) })),

        // ---------- risks ----------
        addRisk: (r) => {
          set((s) => ({ risks: [{ ...r, id: uid("r"), createdAt: new Date().toISOString() }, ...s.risks] }));
          pushActivity(log(`logged ${r.kind} “${r.title}”`, r.projectId));
        },
        updateRisk: (id, patch) => set((s) => ({ risks: s.risks.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
        deleteRisk: (id) => set((s) => ({ risks: s.risks.filter((r) => r.id !== id) })),

        // ---------- team ----------
        addMember: (m) => set((s) => ({ members: [...s.members, { ...m, id: uid("m") }] })),
        updateMember: (id, patch) => set((s) => ({ members: s.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
        deleteMember: (id) =>
          set((s) => ({
            members: s.members.filter((m) => m.id !== id),
            tasks: s.tasks.map((t) => (t.assigneeId === id ? { ...t, assigneeId: null } : t)),
            projects: s.projects.map((p) => ({ ...p, memberIds: p.memberIds.filter((x) => x !== id) })),
          })),

        // ---------- settings ----------
        updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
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
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({
        members: s.members,
        projects: s.projects,
        tasks: s.tasks,
        milestones: s.milestones,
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

// ---------- selectors / helpers ----------
export const useMember = (id: ID | null | undefined) => useStore((s) => (id ? s.members.find((m) => m.id === id) : undefined));
export const useProject = (id: ID | null | undefined) => useStore((s) => (id ? s.projects.find((p) => p.id === id) : undefined));

export function taskKeyOf(task: Task, projects: Project[]) {
  return `${projects.find((p) => p.id === task.projectId)?.key ?? "TASK"}-${task.number}`;
}

export function sortByOrder(a: Task, b: Task) {
  return a.order - b.order;
}
