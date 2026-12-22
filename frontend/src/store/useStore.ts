"use client";

import { create } from "zustand";
import { ApiError, api, saveFile } from "@/lib/api";
import { blockingPhase, methodologyOf } from "@/lib/methodology";
import { canManageProject } from "@/lib/permissions";
import type {
  Expense,
  ID,
  Me,
  Member,
  Milestone,
  Organization,
  OrganizationSummary,
  Phase,
  Project,
  Risk,
  Settings,
  Sprint,
  Subtask,
  Task,
  TaskStatus,
  TimeEntry,
  WidgetId,
  Workspace, SentLogin, Attachment } from "@/lib/types";
import { statusLabel, toISODate } from "@/lib/utils";
import { useUI } from "./useUI";

export const DEFAULT_WIDGETS: WidgetId[] = ["stats", "myTasks", "statusChart", "upcoming", "projects", "workload", "risks", "activity"];

const defaultSettings: Settings = {
  workspaceName: "",
  currentUserId: "",
  theme: "system",
  currency: "EUR",
  weekStartsOn: 1,
  dashboardWidgets: DEFAULT_WIDGETS,
  hiddenWidgets: [],
  emailReminders: true,
};

type NewTask = Partial<Omit<Task, "id" | "number" | "createdAt" | "order" | "subtasks" | "comments">> & { title: string; projectId: ID };
type NewProject = Omit<Project, "id" | "orgId" | "createdAt" | "deletionRequestedAt" | "deletionRequestedById" | "deletionReason">;
type NewMember = Pick<Member, "name" | "role" | "title" | "color" | "capacityHours"> & { email: string };
type Data = Omit<Workspace, "organization" | "me">;

/** Actions that answer a promise resolve to false or null when the server refused; the reason is already on screen. */
interface State extends Data {
  /** The open organization, or null while a super admin is on the platform level */
  organization: Organization | null;
  me: Me | null;
  settings: Settings;
  /** The super admin's console */
  platform: { organizations: OrganizationSummary[]; superAdmins: Member[] };
  /** The server refuses this organization, because it was suspended */
  suspended: boolean;

  // loading
  /** Load the open organization. Throws if that fails. */
  loadWorkspace: () => Promise<void>;
  /** Load the super admin's console. Throws if that fails. */
  loadPlatform: () => Promise<void>;
  /** Fetch the latest data in the background. */
  refresh: () => Promise<void>;
  /** Send edits that are still waiting, e.g. before signing out. */
  flush: () => Promise<void>;
  /**
   * Cut off everything still under way, before switching user or organization.
   * "everything" also empties the store, "organization" keeps who is signed in, "nothing" leaves the screen as it is.
   */
  clear: (what: "everything" | "organization" | "nothing") => void;

  // organizations
  addOrganization: (o: Pick<Organization, "name" | "plan" | "currency"> & { adminName: string; adminEmail: string }) => Promise<SentLogin | null>;
  updateOrganization: (id: ID, patch: Partial<Pick<Organization, "name" | "plan" | "status">>) => Promise<boolean>;
  clearProjects: () => Promise<boolean>;

  // projects
  addProject: (p: NewProject) => Promise<ID | null>;
  updateProject: (id: ID, patch: Partial<Project>) => Promise<boolean>;
  /** Admins only; project managers request it. */
  deleteProject: (id: ID) => Promise<boolean>;
  requestDeletion: (id: ID, reason: string) => Promise<boolean>;
  /** Declines or withdraws the request, so the project stays. */
  cancelDeletion: (id: ID) => Promise<boolean>;

  // tasks
  addTask: (t: NewTask) => Promise<ID | null>;
  updateTask: (id: ID, patch: Partial<Task>) => void;
  deleteTask: (id: ID) => Promise<boolean>;
  /** Move a task into `status`, placed between `prevId` and `nextId` (either can be null). */
  moveTask: (id: ID, status: TaskStatus, prevId: ID | null, nextId: ID | null) => void;
  addSubtask: (taskId: ID, subtask: { title: string; assigneeId?: ID | null; dueDate?: string | null }) => Promise<boolean>;
  updateSubtask: (taskId: ID, subtaskId: ID, patch: Partial<Pick<Subtask, "title" | "assigneeId" | "dueDate">>) => void;
  toggleSubtask: (taskId: ID, subtaskId: ID) => void;
  deleteSubtask: (taskId: ID, subtaskId: ID) => void;
  /** A comment or a reply, with any files */
  addComment: (taskId: ID, comment: { body: string; parentId?: ID; files?: File[] }) => Promise<boolean>;
  editComment: (taskId: ID, commentId: ID, body: string) => Promise<boolean>;
  deleteComment: (taskId: ID, commentId: ID) => void;
  uploadFiles: (taskId: ID, files: File[]) => Promise<boolean>;
  deleteAttachment: (taskId: ID, attachmentId: ID) => void;
  downloadAttachment: (taskId: ID, attachment: Attachment) => Promise<void>;
  /** Staff send their work to a reviewer, who approves (done) or asks for changes (back in progress). */
  requestReview: (taskId: ID, reviewerId: ID, note: string) => Promise<boolean>;
  approveTask: (taskId: ID, note: string) => Promise<boolean>;
  requestChanges: (taskId: ID, note: string) => Promise<boolean>;

  // milestones
  addMilestone: (m: Omit<Milestone, "id">) => Promise<boolean>;
  updateMilestone: (id: ID, patch: Partial<Omit<Milestone, "id" | "projectId">>) => Promise<boolean>;
  deleteMilestone: (id: ID) => Promise<boolean>;

  // sprints
  addSprint: (s: Pick<Sprint, "projectId" | "name" | "goal" | "startDate" | "endDate">) => Promise<boolean>;
  updateSprint: (id: ID, patch: Partial<Pick<Sprint, "name" | "goal" | "startDate" | "endDate">>) => Promise<boolean>;
  deleteSprint: (id: ID) => Promise<boolean>;
  startSprint: (id: ID) => Promise<boolean>;
  /** Finish a sprint; unfinished tasks go to another sprint, or to the backlog with null. */
  completeSprint: (id: ID, moveTo: ID | null) => Promise<boolean>;

  // phases
  addPhase: (p: Pick<Phase, "projectId" | "name" | "deliverable" | "startDate" | "dueDate">) => Promise<boolean>;
  updatePhase: (id: ID, patch: Partial<Pick<Phase, "name" | "deliverable" | "startDate" | "dueDate">>) => Promise<boolean>;
  deletePhase: (id: ID) => Promise<boolean>;
  approvePhase: (id: ID) => Promise<boolean>;
  reopenPhase: (id: ID) => Promise<boolean>;

  // time
  addTimeEntry: (e: Omit<TimeEntry, "id">) => Promise<boolean>;
  deleteTimeEntry: (id: ID) => Promise<boolean>;
  startTimer: (taskId: ID) => Promise<boolean>;
  stopTimer: () => Promise<boolean>;

  // budget
  addExpense: (e: Omit<Expense, "id">) => Promise<boolean>;
  deleteExpense: (id: ID) => Promise<boolean>;

  // risks
  addRisk: (r: Omit<Risk, "id" | "createdAt">) => Promise<boolean>;
  updateRisk: (id: ID, patch: Partial<Omit<Risk, "id" | "projectId" | "createdAt">>) => Promise<boolean>;
  deleteRisk: (id: ID) => Promise<boolean>;

  // people
  /** Returns the new member's temporary password. They join the teams of `projectIds`. */
  addMember: (m: NewMember & { projectIds?: ID[]; sendEmail?: boolean }) => Promise<SentLogin | null>;
  updateMember: (id: ID, patch: Partial<NewMember>) => Promise<boolean>;
  deleteMember: (id: ID) => Promise<boolean>;
  /** New login details with a temporary password, or the password a manager chose. Emailed unless `sendEmail` is false. */
  resetPassword: (id: ID, options?: { password?: string; sendEmail?: boolean }) => Promise<SentLogin | null>;

  // settings
  updateSettings: (patch: Partial<Settings>) => void;
  setWidgetOrder: (ids: WidgetId[]) => void;
  toggleWidget: (id: WidgetId) => void;
}

const empty: Data = {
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
  timer: null,
};

/** How long a task edit waits for more typing before it is sent. */
const TYPING_PAUSE = 500;

const without = <T extends { id: ID }>(list: T[], id: ID) => list.filter((x) => x.id !== id);
const replace = <T extends { id: ID }>(list: T[], item: T) => list.map((x) => (x.id === item.id ? item : x));
const patched = <T extends { id: ID }>(list: T[], id: ID, patch: Partial<NoInfer<T>>) => list.map((x) => (x.id === id ? { ...x, ...patch } : x));

/** The server sends staff no budget. */
const withBudget = (p: Project): Project => ({ ...p, budget: p.budget ?? 0 });

/**
 * The open organization's data, as the server last sent it plus the user's own changes.
 *
 * Quick edits show at once and are sent in the background. If the server refuses a change,
 * it says why and the latest data is loaded again, which undoes the change on screen.
 * The server decides what a user may see and do; checks here only save a round trip.
 */
export const useStore = create<State>()((set, get) => {
  const notify = (message: string) => useUI.getState().notify(message);

  // ---------- talking to the server ----------

  /** Goes up when the user or organization changes, so late answers for the old one are ignored. */
  let session = 0;
  /** Goes up with every change, so a refresh that started before it doesn't undo it. */
  let changes = 0;
  let sending = 0;
  let refreshWhenIdle = false;

  /** Send a change. Afterwards either apply the server's answer or reload everything it may have affected. */
  async function send<T>(request: () => Promise<T>, done: ((answer: T) => void) | "reload" = () => {}): Promise<T | null> {
    const mine = session;
    changes++;
    sending++;
    let answer: T | null = null;
    try {
      answer = await request();
      if (mine !== session) return answer;
      if (done === "reload") refreshWhenIdle = true;
      else done(answer);
      scheduleActivities();
    } catch (error) {
      if (mine === session) {
        notify(error instanceof ApiError ? error.message : "Something went wrong. Try again.");
        refreshWhenIdle = true;
      }
    } finally {
      sending--;
    }
    if (mine === session && refreshWhenIdle) await get().refresh();
    return answer;
  }

  /** For requests without an answer worth keeping: did it work? */
  const ok = async (request: () => Promise<unknown>, done?: "reload" | (() => void)) => (await send(() => request().then(() => true), done)) ?? false;

  // The server writes the activity feed; fetch it once things settle
  let activityTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleActivities() {
    clearTimeout(activityTimer);
    const mine = session;
    activityTimer = setTimeout(async () => {
      if (!get().organization) return;
      const activities = await api.get<Workspace["activities"]>("/activities").catch(() => null);
      if (activities && mine === session) set({ activities });
    }, 1500);
  }

  /** Load the workspace, noticing if the organization was suspended meanwhile. */
  async function fetchWorkspace(): Promise<Workspace> {
    const mine = session;
    try {
      return await api.get<Workspace>("/workspace");
    } catch (error) {
      if (mine === session && error instanceof ApiError && error.status === 403) set({ suspended: true });
      throw error;
    }
  }

  const reloadPlatform = () => void get().loadPlatform().catch(() => {});

  function applyWorkspace({ organization, me, ...data }: Workspace) {
    set((s) => ({ ...data, tasks: data.tasks.map(fullTask), projects: data.projects.map(withBudget), organization, me, suspended: false, settings: settingsFor(s.settings, me, organization) }));
  }

  function settingsFor(current: Settings, me: Me, organization: Organization | null): Settings {
    return {
      ...defaultSettings,
      theme: current.theme,
      ...me.preferences,
      currentUserId: me.id,
      ...(organization ? { workspaceName: organization.name, currency: organization.currency, weekStartsOn: organization.weekStartsOn } : {}),
    };
  }

  // ---------- task edits ----------

  // Edits to one task are collected while the user types, then sent in order
  const waiting = new Map<ID, { patch: Partial<Task>; timer: ReturnType<typeof setTimeout> }>();
  const lanes = new Map<ID, Promise<unknown>>();

  const showTask = (task: Task) => set((s) => ({ tasks: replace(s.tasks, fullTask(task)) }));

  /** Run a request for a task after its earlier ones, then show the server's version unless newer edits are waiting. */
  function inLane(id: ID, request: () => Promise<Task>): Promise<Task | null> {
    const mine = session;
    const before = lanes.get(id) ?? Promise.resolve();
    const lane: Promise<Task | null> = before.then(() => {
      if (mine !== session) return null;
      return send(request, (task) => {
        if (!waiting.has(id) && lanes.get(id) === lane) showTask(task);
      });
    });
    lanes.set(id, lane);
    void lane.finally(() => {
      if (lanes.get(id) === lane) lanes.delete(id);
    });
    return lane;
  }

  function sendEdits(id: ID, keepalive = false): Promise<unknown> {
    const edit = waiting.get(id);
    if (!edit) return lanes.get(id) ?? Promise.resolve();
    clearTimeout(edit.timer);
    waiting.delete(id);
    return inLane(id, () => api.patch<Task>(`/tasks/${id}`, edit.patch, { keepalive }));
  }

  /** Finish a task's edits before doing something else with it. */
  function afterEdits(id: ID, request: () => Promise<Task>) {
    void sendEdits(id);
    return inLane(id, request);
  }

  if (typeof window !== "undefined") {
    // Don't lose the last words typed when the tab closes
    window.addEventListener("pagehide", () => [...waiting.keys()].forEach((id) => void sendEdits(id, true)));
  }

  /** Why the phase rules forbid this version of a task, if they do. The server checks the same. */
  function phaseProblem(next: Task, before: Task) {
    const { phases, projects } = get();
    const phase = phases.find((p) => p.id === next.phaseId);
    if (!phase || !methodologyOf(projects.find((p) => p.id === next.projectId)).phases) return null;
    const moved = before.phaseId !== next.phaseId;
    if (phase.approvedAt && (moved || (next.status !== before.status && next.status !== "done"))) return `“${phase.name}” is already approved. Reopen the phase to change its tasks.`;
    const blocker = blockingPhase(phase, phases);
    const started = !["backlog", "todo"].includes(next.status);
    if (blocker && started && (moved || next.status !== before.status)) return `“${phase.name}” can't start until “${blocker.name}” is approved.`;
    return null;
  }

  /** Show a task change right away. Returns false, with the reason on screen, if the rules forbid it. */
  function changeTask(id: ID, patch: Partial<Task>): boolean {
    const { tasks, projects, me } = get();
    const before = tasks.find((t) => t.id === id);
    if (!before) return false;
    const next: Task = { ...before, ...patch };
    const project = projects.find((p) => p.id === next.projectId);
    if (next.projectId !== before.projectId) Object.assign(next, { milestoneId: null, sprintId: null, phaseId: null });
    // A sprint has no backlog column: planning a task readies it, sending it back unplans it
    if (next.sprintId && next.status === "backlog") {
      if (next.sprintId !== before.sprintId) next.status = "todo";
      else if (canManageProject(me ?? undefined, project)) next.sprintId = null;
      else {
        notify("Only a project manager can take a task out of the sprint.");
        return false;
      }
    }
    const problem = phaseProblem(next, before);
    if (problem) {
      notify(problem);
      return false;
    }
    // Staff finish through a reviewer: ask who, instead of moving the task
    if (next.status !== before.status && !canManageProject(me ?? undefined, project) && (next.status === "done" || (next.status === "review" && !next.reviewerId))) {
      useUI.getState().askReview(id);
      return false;
    }
    if (next.status !== before.status) {
      next.completedAt = next.status === "done" ? new Date().toISOString() : null;
      const limit = methodologyOf(project).wip ? project?.wipLimits[next.status] : undefined;
      if (limit && tasks.filter((t) => t.projectId === next.projectId && t.status === next.status).length >= limit)
        notify(`${statusLabel(next.status)} is over its limit of ${limit}. Finish something before starting more.`);
    }
    changes++;
    showTask(next);
    return true;
  }

  // ---------- preferences ----------

  function savePreferences(preferences: Me["preferences"]) {
    set((s) => ({ settings: { ...s.settings, ...preferences }, me: s.me && { ...s.me, preferences: { ...s.me.preferences, ...preferences } } }));
    if (get().me) void ok(() => api.patch("/users/me", { preferences }));
  }

  return {
    ...empty,
    organization: null,
    me: null,
    settings: defaultSettings,
    platform: { organizations: [], superAdmins: [] },
    suspended: false,

    // ---------- loading ----------
    loadWorkspace: async () => {
      const mine = session;
      const workspace = await fetchWorkspace();
      if (mine === session) applyWorkspace(workspace);
    },
    loadPlatform: async () => {
      const mine = session;
      const [me, organizations, superAdmins] = await Promise.all([
        api.get<Me>("/users/me", { platform: true }),
        api.get<OrganizationSummary[]>("/organizations", { platform: true }),
        api.get<Member[]>("/users?role=super_admin", { platform: true }),
      ]);
      if (mine === session) set((s) => ({ me, platform: { organizations, superAdmins }, settings: settingsFor(s.settings, me, s.organization) }));
    },
    refresh: async () => {
      // Wait for the user's own changes first; the last one to finish refreshes
      if (sending || waiting.size) {
        refreshWhenIdle = true;
        return;
      }
      refreshWhenIdle = false;
      const before = changes;
      const mine = session;
      try {
        if (!get().organization) return await get().loadPlatform();
        const workspace = await fetchWorkspace();
        if (mine !== session) return;
        if (before === changes) applyWorkspace(workspace);
        else await get().refresh(); // something changed meanwhile, so this answer is old
      } catch {
        // What is on screen stays; the next change or visit tries again
        refreshWhenIdle = mine === session;
      }
    },
    flush: async () => {
      await Promise.all([...waiting.keys()].map((id) => sendEdits(id)));
      await Promise.all(lanes.values());
    },
    clear: (what) => {
      session++;
      refreshWhenIdle = false;
      clearTimeout(activityTimer);
      waiting.forEach((edit) => clearTimeout(edit.timer));
      waiting.clear();
      lanes.clear();
      if (what === "nothing") return;
      set({ ...empty, organization: null, suspended: false });
      // The theme stays, so the login page doesn't flash
      if (what === "everything") set((s) => ({ me: null, platform: { organizations: [], superAdmins: [] }, settings: { ...defaultSettings, theme: s.settings.theme } }));
    },

    // ---------- organizations ----------
    addOrganization: async (o) => {
      const created = await send(() => api.post<Answer>("/organizations", o), reloadPlatform);
      return created && sentLogin(created);
    },
    updateOrganization: (id, patch) => ok(() => api.patch(`/organizations/${id}`, patch), reloadPlatform),
    clearProjects: () => ok(() => api.delete("/workspace/projects"), "reload"),

    // ---------- projects ----------
    addProject: async (p) => {
      const project = await send(
        () => api.post<Project>("/projects", p),
        (created) => {
          set((s) => ({ projects: [...s.projects, withBudget(created)] }));
          refreshWhenIdle = true; // brings the standard phases
        },
      );
      return project?.id ?? null;
    },
    updateProject: (id, patch) => ok(() => api.patch(`/projects/${id}`, patch), "reload"),
    deleteProject: (id) => {
      set((s) => ({ projects: without(s.projects, id), tasks: s.tasks.filter((t) => t.projectId !== id) }));
      return ok(() => api.delete(`/projects/${id}`), "reload");
    },
    requestDeletion: (id, reason) => ok(() => api.post(`/projects/${id}/deletion-request`, { reason }), "reload"),
    cancelDeletion: (id) => ok(() => api.delete(`/projects/${id}/deletion-request`), "reload"),

    // ---------- tasks ----------
    addTask: async (t) => {
      const task = await send(
        () => api.post<Task>("/tasks", t),
        (created) => set((s) => ({ tasks: [...s.tasks, fullTask(created)] })),
      );
      return task?.id ?? null;
    },
    updateTask: (id, patch) => {
      if (!changeTask(id, patch)) return;
      const edit = waiting.get(id);
      clearTimeout(edit?.timer);
      const typing = Object.keys(patch).some((k) => ["title", "description", "estimateHours"].includes(k));
      waiting.set(id, { patch: { ...edit?.patch, ...patch }, timer: setTimeout(() => void sendEdits(id), typing ? TYPING_PAUSE : 0) });
    },
    deleteTask: (id) => {
      clearTimeout(waiting.get(id)?.timer);
      waiting.delete(id);
      set((s) => ({ tasks: without(s.tasks, id), timeEntries: s.timeEntries.filter((e) => e.taskId !== id), timer: s.timer?.taskId === id ? null : s.timer }));
      return ok(() => api.delete(`/tasks/${id}`));
    },
    moveTask: (id, status, prevId, nextId) => {
      const { tasks } = get();
      const prev = tasks.find((t) => t.id === prevId)?.order;
      const next = tasks.find((t) => t.id === nextId)?.order;
      let order = 1000;
      if (prev !== undefined && next !== undefined) order = (prev + next) / 2;
      else if (prev !== undefined) order = prev + 1000;
      else if (next !== undefined) order = next - 1000;
      if (changeTask(id, { status, order })) void afterEdits(id, () => api.post<Task>(`/tasks/${id}/move`, { status, prevId, nextId }));
    },
    addSubtask: async (taskId, subtask) => !!(await afterEdits(taskId, () => api.post<Task>(`/tasks/${taskId}/subtasks`, subtask))),
    updateSubtask: (taskId, subtaskId, patch) => {
      const task = get().tasks.find((t) => t.id === taskId);
      if (!task) return;
      showTask({ ...task, subtasks: patched<Subtask>(task.subtasks, subtaskId, patch) });
      void afterEdits(taskId, () => api.patch<Task>(`/tasks/${taskId}/subtasks/${subtaskId}`, patch));
    },
    toggleSubtask: (taskId, subtaskId) => {
      const task = get().tasks.find((t) => t.id === taskId);
      const subtask = task?.subtasks.find((x) => x.id === subtaskId);
      if (!task || !subtask) return;
      const done = !subtask.done;
      showTask({ ...task, subtasks: patched<Subtask>(task.subtasks, subtaskId, { done }) });
      void afterEdits(taskId, () => api.patch<Task>(`/tasks/${taskId}/subtasks/${subtaskId}`, { done }));
    },
    deleteSubtask: (taskId, subtaskId) => {
      const task = get().tasks.find((t) => t.id === taskId);
      if (!task) return;
      showTask({ ...task, subtasks: without(task.subtasks, subtaskId) });
      void afterEdits(taskId, () => api.delete(`/tasks/${taskId}/subtasks/${subtaskId}`).then(() => api.get<Task>(`/tasks/${taskId}`)));
    },
    addComment: async (taskId, { body, parentId, files = [] }) => {
      let payload: object | FormData = { body, parentId };
      if (files.length) {
        const form = new FormData();
        form.append("body", body);
        if (parentId) form.append("parentId", parentId);
        files.forEach((f) => form.append("files", f));
        payload = form;
      }
      return !!(await afterEdits(taskId, () => api.post<Task>(`/tasks/${taskId}/comments`, payload)));
    },
    editComment: async (taskId, commentId, body) => !!(await afterEdits(taskId, () => api.patch<Task>(`/tasks/${taskId}/comments/${commentId}`, { body }))),
    deleteComment: (taskId, commentId) => {
      const task = get().tasks.find((t) => t.id === taskId);
      if (!task) return;
      // Replies and files go with it
      const gone = new Set([commentId, ...task.comments.filter((c) => c.parentId === commentId).map((c) => c.id)]);
      showTask({ ...task, comments: task.comments.filter((c) => !gone.has(c.id)), attachments: task.attachments.filter((a) => !a.commentId || !gone.has(a.commentId)) });
      void afterEdits(taskId, () => api.delete(`/tasks/${taskId}/comments/${commentId}`).then(() => api.get<Task>(`/tasks/${taskId}`)));
    },
    uploadFiles: async (taskId, files) => {
      const form = new FormData();
      files.forEach((f) => form.append("files", f));
      return !!(await afterEdits(taskId, () => api.post<Task>(`/tasks/${taskId}/attachments`, form)));
    },
    deleteAttachment: (taskId, attachmentId) => {
      const task = get().tasks.find((t) => t.id === taskId);
      if (!task) return;
      showTask({ ...task, attachments: without(task.attachments, attachmentId) });
      void afterEdits(taskId, () => api.delete(`/tasks/${taskId}/attachments/${attachmentId}`).then(() => api.get<Task>(`/tasks/${taskId}`)));
    },
    downloadAttachment: async (taskId, attachment) => {
      try {
        saveFile(await api.blob(`/tasks/${taskId}/attachments/${attachment.id}`), attachment.fileName);
      } catch (error) {
        notify((error as Error).message);
      }
    },
    requestReview: async (taskId, reviewerId, note) => !!(await afterEdits(taskId, () => api.post<Task>(`/tasks/${taskId}/review`, { reviewerId, note }))),
    approveTask: async (taskId, note) => !!(await afterEdits(taskId, () => api.post<Task>(`/tasks/${taskId}/review/approve`, { note }))),
    requestChanges: async (taskId, note) => !!(await afterEdits(taskId, () => api.post<Task>(`/tasks/${taskId}/review/changes`, { note }))),

    // ---------- milestones ----------
    addMilestone: async (m) =>
      !!(await send(
        () => api.post<Milestone>("/milestones", m),
        (created) => set((s) => ({ milestones: [...s.milestones, created] })),
      )),
    updateMilestone: (id, patch) => {
      set((s) => ({ milestones: patched(s.milestones, id, patch) }));
      return ok(() => api.patch(`/milestones/${id}`, patch));
    },
    deleteMilestone: (id) => {
      set((s) => ({ milestones: without(s.milestones, id), tasks: s.tasks.map((t) => (t.milestoneId === id ? { ...t, milestoneId: null } : t)) }));
      return ok(() => api.delete(`/milestones/${id}`));
    },

    // ---------- sprints ----------
    addSprint: async (sprint) =>
      !!(await send(
        () => api.post<Sprint>("/sprints", sprint),
        (created) => set((s) => ({ sprints: [...s.sprints, created] })),
      )),
    updateSprint: (id, patch) => ok(() => api.patch(`/sprints/${id}`, patch), "reload"),
    deleteSprint: (id) => ok(() => api.delete(`/sprints/${id}`), "reload"),
    startSprint: (id) => ok(() => api.post(`/sprints/${id}/start`), "reload"),
    completeSprint: (id, moveTo) => ok(() => api.post(`/sprints/${id}/complete`, { moveTo }), "reload"),

    // ---------- phases ----------
    addPhase: async (phase) =>
      !!(await send(
        () => api.post<Phase>("/phases", phase),
        (created) => set((s) => ({ phases: [...s.phases, created] })),
      )),
    updatePhase: (id, patch) => ok(() => api.patch(`/phases/${id}`, patch), "reload"),
    deletePhase: (id) => ok(() => api.delete(`/phases/${id}`), "reload"),
    approvePhase: (id) => ok(() => api.post(`/phases/${id}/approve`), "reload"),
    reopenPhase: (id) => ok(() => api.post(`/phases/${id}/reopen`), "reload"),

    // ---------- time ----------
    addTimeEntry: async (e) =>
      !!(await send(
        () => api.post<TimeEntry>("/time-entries", e),
        (created) => set((s) => ({ timeEntries: [created, ...s.timeEntries] })),
      )),
    deleteTimeEntry: (id) => {
      set((s) => ({ timeEntries: without(s.timeEntries, id) }));
      return ok(() => api.delete(`/time-entries/${id}`));
    },
    startTimer: async (taskId) => {
      const replacing = !!get().timer;
      const started = await send(
        () => api.post<Pick<Workspace, "timer">>("/timer/start", { taskId }),
        ({ timer }) => {
          set({ timer });
          if (replacing) refreshWhenIdle = true; // brings the entry for the timer it replaced
        },
      );
      return !!started;
    },
    stopTimer: async () => {
      const stopped = await send(
        () => api.post<{ entry: TimeEntry | null }>("/timer/stop", { date: toISODate(new Date()) }),
        ({ entry }) => set((s) => ({ timer: null, timeEntries: entry ? [entry, ...s.timeEntries] : s.timeEntries })),
      );
      return !!stopped;
    },

    // ---------- budget ----------
    addExpense: async (e) =>
      !!(await send(
        () => api.post<Expense>("/expenses", e),
        (created) => set((s) => ({ expenses: [created, ...s.expenses] })),
      )),
    deleteExpense: (id) => {
      set((s) => ({ expenses: without(s.expenses, id) }));
      return ok(() => api.delete(`/expenses/${id}`));
    },

    // ---------- risks ----------
    addRisk: async (r) =>
      !!(await send(
        () => api.post<Risk>("/risks", r),
        (created) => set((s) => ({ risks: [created, ...s.risks] })),
      )),
    updateRisk: (id, patch) => {
      set((s) => ({ risks: patched(s.risks, id, patch) }));
      return ok(() => api.patch(`/risks/${id}`, patch));
    },
    deleteRisk: (id) => {
      set((s) => ({ risks: without(s.risks, id) }));
      return ok(() => api.delete(`/risks/${id}`));
    },

    // ---------- people ----------
    addMember: async (m) => {
      const platform = m.role === "super_admin";
      const created = await send(() => api.post<Answer>("/users", m, { platform }), platform ? reloadPlatform : "reload");
      return created && sentLogin(created);
    },
    updateMember: (id, patch) => ok(() => api.patch(`/users/${id}`, patch), "reload"),
    deleteMember: (id) => {
      const platform = get().platform.superAdmins.some((m) => m.id === id);
      return ok(() => api.delete(`/users/${id}`, { platform }), platform ? reloadPlatform : "reload");
    },
    resetPassword: async (id, options = {}) => {
      const sent = await send(() => api.post<Answer>(`/users/${id}/reset-password`, options));
      return sent && sentLogin(sent);
    },

    // ---------- settings ----------
    updateSettings: ({ workspaceName, currency, weekStartsOn, theme, dashboardWidgets, hiddenWidgets, emailReminders }) => {
      const shared = Object.entries({ name: workspaceName, currency, weekStartsOn }).filter(([, v]) => v !== undefined);
      if (shared.length) {
        void send(
          () => api.patch<Organization>("/organizations/current", Object.fromEntries(shared)),
          (organization) => set((s) => ({ organization, settings: s.me ? settingsFor(s.settings, s.me, organization) : s.settings })),
        );
      }
      const personal = Object.entries({ theme, dashboardWidgets, hiddenWidgets, emailReminders }).filter(([, v]) => v !== undefined);
      if (personal.length) savePreferences(Object.fromEntries(personal));
    },
    setWidgetOrder: (ids) => savePreferences({ dashboardWidgets: ids }),
    toggleWidget: (id) => {
      const { hiddenWidgets } = get().settings;
      savePreferences({ hiddenWidgets: hiddenWidgets.includes(id) ? hiddenWidgets.filter((w) => w !== id) : [...hiddenWidgets, id] });
    },
  };
});

// ---------- helpers ----------

/** Fills in what an older server leaves out, such as files and reviewers, so a deploy in progress doesn't break the screens. */
const fullTask = (t: Task): Task => ({
  ...t,
  attachments: t.attachments ?? [],
  reviewerId: t.reviewerId ?? null,
  reviewRequestedAt: t.reviewRequestedAt ?? null,
  subtasks: t.subtasks.map((st) => ({ ...st, assigneeId: st.assigneeId ?? null, dueDate: st.dueDate ?? null })),
  comments: t.comments.map((c) => ({ ...c, parentId: c.parentId ?? null, kind: c.kind ?? "comment", editedAt: c.editedAt ?? null })),
});

type Answer = { temporaryPassword?: string; emailed: boolean | null };
const sentLogin = ({ temporaryPassword, emailed }: Answer): SentLogin => ({ password: temporaryPassword, emailed });

export function taskKeyOf(task: Task, projects: Project[]) {
  return `${projects.find((p) => p.id === task.projectId)?.key ?? "TASK"}-${task.number}`;
}

export function sortByOrder(a: Task, b: Task) {
  return a.order - b.order;
}
