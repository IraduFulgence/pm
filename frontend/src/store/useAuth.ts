"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { loginRequest, type LoginResponse } from "@/lib/auth";
import { canWorkOnTask, isAdmin, isManager, isSuperAdmin } from "@/lib/permissions";
import { planOf } from "@/lib/plans";
import type { Task } from "@/lib/types";
import { currentOrg, useStore, useWorkspace } from "./useStore";
import { useUI } from "./useUI";

export const SESSION_KEY = "pmk-session";

interface AuthState {
  session: LoginResponse | null;
  /** True after an explicit sign-out, so the next login starts at the dashboard. */
  signedOut: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      signedOut: false,
      login: async (email, password) => {
        const session = await loginRequest(email, password, useStore.getState().members);
        set({ session, signedOut: false });
      },
      logout: () => {
        // Log a running timer to the person who started it, not to whoever signs in next
        useStore.getState().stopTimer();
        useUI.getState().reset();
        set({ session: null, signedOut: true });
      },
    }),
    {
      name: SESSION_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({ session: s.session }),
    },
  ),
);

/** Load the saved session and point the workspace at its user. Call after the workspace store is loaded. */
export async function restoreSession() {
  await useAuth.persist.rehydrate();
  applySession();
}

function applySession() {
  const id = useAuth.getState().session?.user.id ?? "";
  if (useStore.getState().settings.currentUserId !== id) useStore.getState().setCurrentUser(id);
}
useAuth.subscribe(applySession);

/** The signed-in member, or undefined. Read live, so a role change or removal applies right away. */
export function useCurrentUser() {
  const id = useAuth((s) => s.session?.user.id);
  return useWorkspace((s) => (id ? s.members.find((m) => m.id === id) : undefined));
}

/** The organization on screen, or undefined while a super admin is on the platform level. */
export const useOrg = () => useWorkspace(currentOrg);

/** How much of its plan the open organization uses. */
export function useOrgUsage() {
  const org = useOrg();
  const members = useWorkspace((s) => s.members.filter((m) => m.orgId === org?.id).length);
  const projects = useWorkspace((s) => s.projects.filter((p) => p.orgId === org?.id).length);
  return { plan: planOf(org?.plan ?? "starter"), members, projects };
}

export function usePermissions() {
  const user = useCurrentUser();
  const projects = useStore((s) => s.projects);
  return {
    user,
    isSuperAdmin: isSuperAdmin(user),
    isAdmin: isAdmin(user),
    /** Projects are already limited to the ones the user is assigned to, so this covers every project on screen. */
    canManage: isManager(user),
    canWorkOn: (task: Task) => canWorkOnTask(user, task, projects.find((p) => p.id === task.projectId)),
  };
}
