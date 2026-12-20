import type { ID, Member, Project, Role, Task } from "./types";

/**
 * Who can do what. Every role check in the app goes through this file.
 * These checks shape the UI only; the API enforces the same rules.
 *
 * - super_admin      runs the platform: every organization, its plan and status
 * - admin            runs one organization: members, projects, settings
 * - project_manager  creates and manages their own projects and adds staff; deleting a project needs an admin
 * - staff            sees their assigned projects and works on their own tasks
 *
 * Everyone except a super admin belongs to one organization and never sees another one.
 */
type User = Member | undefined;

export const ROLES: { id: Role; label: string; summary: string }[] = [
  { id: "super_admin", label: "Super admin", summary: "Runs the platform and every organization on it" },
  { id: "admin", label: "Admin", summary: "Manages the organization, its people and projects" },
  { id: "project_manager", label: "Project manager", summary: "Creates and runs projects, and adds staff" },
  { id: "staff", label: "Staff", summary: "Works on own tasks in assigned projects" },
];

/** Roles that exist inside an organization. */
export const ORG_ROLES = ROLES.filter((r) => r.id !== "super_admin");

export const roleLabel = (role: Role) => ROLES.find((r) => r.id === role)?.label ?? role;

export const isSuperAdmin = (user: User) => user?.role === "super_admin";

export const isAdmin = (user: User) => isSuperAdmin(user) || user?.role === "admin";

/** Can manage work (tasks, sprints, phases, budget, risks) in at least the projects they are assigned to. */
export const isManager = (user: User) => isAdmin(user) || user?.role === "project_manager";

export const isOnProject = (memberId: ID, project: Project) => project.ownerId === memberId || project.memberIds.includes(memberId);

export const canViewProject = (user: User, project: Project | undefined) =>
  !!user && !!project && (isSuperAdmin(user) || (project.orgId === user.orgId && (isAdmin(user) || isOnProject(user.id, project))));

export const canManageProject = (user: User, project: Project | undefined) => isManager(user) && canViewProject(user, project);

/** Move the task, tick subtasks, comment and log time. Staff can do this on their own tasks only. */
export const canWorkOnTask = (user: User, task: Task, project: Project | undefined) =>
  canManageProject(user, project) || (canViewProject(user, project) && task.assigneeId === user?.id);

/** The roles someone can give a new member. Project managers only add staff. */
export const rolesToAdd = (user: User) => (isAdmin(user) ? ORG_ROLES : ORG_ROLES.filter((r) => r.id === "staff"));

/** Admins manage people in their own organization; only a super admin manages super admins. */
export const canManageMember = (user: User, member: Pick<Member, "role" | "orgId">) =>
  isSuperAdmin(user) || (isAdmin(user) && member.role !== "super_admin" && member.orgId === user?.orgId);

/** Who may send someone new login details or set their password: admins for the people they manage, project managers for staff on their projects. */
export const canSetPassword = (user: User, member: Pick<Member, "id" | "role" | "orgId">, projects: Pick<Project, "ownerId" | "memberIds">[]) =>
  !!user &&
  member.id !== user.id &&
  (canManageMember(user, member) || (user.role === "project_manager" && member.role === "staff" && projects.some((p) => p.ownerId === member.id || p.memberIds.includes(member.id))));

const MANAGER_ROUTES = ["/team", "/budget", "/risks", "/reports"];
const PLATFORM_ROUTE = "/organizations";

/** `inOrg` is false while a super admin has not opened an organization. */
export function canAccessRoute(user: User, pathname: string, inOrg: boolean) {
  const under = (route: string) => pathname === route || pathname.startsWith(`${route}/`);
  if (!user) return false;
  if (under(PLATFORM_ROUTE)) return isSuperAdmin(user);
  if (!inOrg) return under("/settings");
  return isManager(user) || !MANAGER_ROUTES.some(under);
}
