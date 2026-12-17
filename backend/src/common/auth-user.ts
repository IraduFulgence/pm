import { Role } from '../users/enums/role.enum.js';

/** The signed-in user, as `@CurrentUser()` provides it. */
export interface AuthUser {
  userId: string;
  email: string;
  role: Role;
  /**
   * The organization this request works in: the user's own, or the one a super
   * admin opened with the `X-Org-Id` header. Null for a super admin without it.
   */
  orgId: string | null;
}

export const ADMINS = [Role.SUPER_ADMIN, Role.ADMIN];
export const MANAGERS = [...ADMINS, Role.PROJECT_MANAGER];

export const isAdmin = (user: { role: Role }) => ADMINS.includes(user.role);
export const isManager = (user: { role: Role }) => MANAGERS.includes(user.role);
