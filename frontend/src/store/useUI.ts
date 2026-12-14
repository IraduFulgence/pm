"use client";

import { create } from "zustand";
import type { ID, TaskStatus } from "@/lib/types";

interface NewTaskDefaults {
  projectId?: ID;
  status?: TaskStatus;
  dueDate?: string;
  milestoneId?: ID;
}

interface UIState {
  /** Task shown in the detail drawer */
  openTaskId: ID | null;
  openTask: (id: ID | null) => void;

  /** "New task" modal; `false` when closed, defaults object when open */
  newTask: NewTaskDefaults | false;
  openNewTask: (defaults?: NewTaskDefaults) => void;
  closeNewTask: () => void;

  /** "New / edit project" modal */
  projectModal: { id?: ID } | false;
  openProjectModal: (id?: ID) => void;
  closeProjectModal: () => void;

  /** Mobile navigation drawer */
  navOpen: boolean;
  setNavOpen: (v: boolean) => void;

  /** Global search / command palette */
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;

  /** Board / list project filter shared across views */
  projectFilter: ID | "all";
  setProjectFilter: (v: ID | "all") => void;
}

export const useUI = create<UIState>((set) => ({
  openTaskId: null,
  openTask: (id) => set({ openTaskId: id }),
  newTask: false,
  openNewTask: (defaults = {}) => set({ newTask: defaults }),
  closeNewTask: () => set({ newTask: false }),
  projectModal: false,
  openProjectModal: (id) => set({ projectModal: { id } }),
  closeProjectModal: () => set({ projectModal: false }),
  navOpen: false,
  setNavOpen: (v) => set({ navOpen: v }),
  searchOpen: false,
  setSearchOpen: (v) => set({ searchOpen: v }),
  projectFilter: "all",
  setProjectFilter: (v) => set({ projectFilter: v }),
}));
