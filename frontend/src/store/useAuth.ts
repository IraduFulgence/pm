"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ApiError, onUnauthorized, setCredentials } from "@/lib/api";
import { loginRequest, type LoginResponse } from "@/lib/auth";
import { canWorkOnTask, isAdmin, isManager, isSuperAdmin } from "@/lib/permissions";
import type { ID, Task } from "@/lib/types";
import { useStore } from "./useStore";
import { useUI } from "./useUI";

export const SESSION_KEY = "pmk-session";

interface AuthState {
  session: LoginResponse | null;
  /** The organization a super admin has opened */
  orgId: ID | null;
  /** True after an explicit sign-out, so the next login starts at the dashboard. */
  signedOut: boolean;
  /** Why the data couldn't be loaded, if it couldn't */
  problem: string | null;
  /** Throws an error with a message for the user. */
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Load the signed-in user's data; problems end up in `problem`. */
  load: () => Promise<void>;
  /** Open an organization's workspace, or go back to the platform with null. */
  openOrganization: (id: ID | null) => Promise<boolean>;
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      session: null,
      orgId: null,
      signedOut: false,
      problem: null,

      login: async (email, password) => {
        const session = await loginRequest(email, password);
        useStore.getState().clear("everything");
        set({ session, orgId: null, signedOut: false });
        await get().load();
      },

      logout: async () => {
        await useStore.getState().flush();
        endSession({ signedOut: true });
      },

      load: async () => {
        const { session, orgId } = get();
        if (!session) return;
        set({ problem: null });
        const { loadPlatform, loadWorkspace } = useStore.getState();
        try {
          await (session.user.role === "super_admin" && !orgId ? loadPlatform() : loadWorkspace());
        } catch (error) {
          if (get().session !== session || useStore.getState().suspended) return;
          if (orgId && error instanceof ApiError && error.status === 400) {
            // The opened organization no longer exists
            set({ orgId: null });
            return get().load();
          }
          set({ problem: error instanceof ApiError ? error.message : "Something went wrong. Try again." });
        }
      },

      openOrganization: async (id) => {
        const store = useStore.getState();
        const before = get().orgId;
        await store.flush();
        useUI.getState().reset();
        store.clear(id ? "nothing" : "organization");
        set({ orgId: id });
        if (!id) {
          await get().load();
          return true;
        }
        try {
          await store.loadWorkspace();
          return true;
        } catch (error) {
          set({ orgId: before });
          useUI.getState().notify((error as Error).message);
          return false;
        }
      },
    }),
    {
      name: SESSION_KEY,
      version: 2,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: ({ session, orgId }) => ({ session, orgId }),
      // Sessions from before the API existed have no real token
      migrate: () => ({ session: null, orgId: null }),
    },
  ),
);

const applyCredentials = ({ session, orgId }: AuthState) => setCredentials(session && { token: session.accessToken, orgId });
useAuth.subscribe(applyCredentials);

function endSession({ signedOut }: { signedOut: boolean }) {
  useStore.getState().clear("everything");
  useUI.getState().reset();
  useAuth.setState({ session: null, orgId: null, signedOut, problem: null });
}

// Expired token, removed account: back to the login page, and afterwards to the same place
onUnauthorized(() => {
  endSession({ signedOut: false });
  useUI.getState().notify("Your session has ended. Sign in again.");
});

/** Pick up the session saved in this browser, or one that another tab just changed. */
export async function restoreSession() {
  const before = useAuth.getState();
  await useAuth.persist.rehydrate();
  const { session, orgId, load } = useAuth.getState();
  const same = before.session?.accessToken === session?.accessToken && before.orgId === orgId;
  if (same && useStore.getState().me) return;
  useStore.getState().clear("everything");
  await load();
}

/** The signed-in person as the server knows them, or undefined while nobody is. */
export const useCurrentUser = () => useStore((s) => s.me) ?? undefined;

/** The organization on screen, or undefined while a super admin is on the platform level. */
export const useOrg = () => useStore((s) => s.organization) ?? undefined;

/** How much of its plan the open organization uses. Only admins see every project; others go by the server's count. */
export function useOrgUsage() {
  const plan = useStore((s) => s.organization?.limits) ?? { label: "", seats: null, projects: null, storageMb: null };
  const members = useStore((s) => s.members.length);
  const projects = useStore((s) => (isAdmin(s.me ?? undefined) ? s.projects.length : (s.organization?.usage.projects ?? 0)));
  // Bytes of task files; as of the last load
  const storage = useStore((s) => s.organization?.usage.storage ?? 0);
  return { plan, members, projects, storage };
}

export function usePermissions() {
  const user = useCurrentUser();
  const projects = useStore((s) => s.projects);
  return {
    user,
    isSuperAdmin: isSuperAdmin(user),
    isAdmin: isAdmin(user),
    /** The server only sends projects the user is assigned to, so this covers every project on screen. */
    canManage: isManager(user),
    canWorkOn: (task: Task) => canWorkOnTask(user, task, projects.find((p) => p.id === task.projectId)),
  };
}
