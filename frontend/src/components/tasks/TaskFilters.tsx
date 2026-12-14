"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Select } from "@/components/ui";
import type { Priority, Task } from "@/lib/types";
import { PRIORITIES } from "@/lib/utils";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export interface TaskFilterState {
  q: string;
  assignee: string; // "all" | "me" | "none" | memberId
  priority: Priority | "all";
}

/** Filters shared by Board and Tasks. The project filter lives in the UI store so it persists between the two views. */
export function useTaskFilters(fixedProjectId?: string) {
  const tasks = useStore((s) => s.tasks);
  const me = useStore((s) => s.settings.currentUserId);
  const projectFilter = useUI((s) => s.projectFilter);
  const [state, setState] = useState<TaskFilterState>({ q: "", assignee: "all", priority: "all" });
  const projectId = fixedProjectId ?? projectFilter;

  const filtered = useMemo(() => {
    const q = state.q.trim().toLowerCase();
    return tasks.filter((t: Task) => {
      if (projectId !== "all" && t.projectId !== projectId) return false;
      if (state.assignee === "me" && t.assigneeId !== me) return false;
      if (state.assignee === "none" && t.assigneeId) return false;
      if (!["all", "me", "none"].includes(state.assignee) && t.assigneeId !== state.assignee) return false;
      if (state.priority !== "all" && t.priority !== state.priority) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.labels.some((l) => l.includes(q))) return false;
      return true;
    });
  }, [tasks, projectId, state, me]);

  return { state, setState, filtered };
}

export function TaskFilterBar({
  state,
  setState,
  showProject = true,
}: {
  state: TaskFilterState;
  setState: (s: TaskFilterState) => void;
  showProject?: boolean;
}) {
  const projects = useStore((s) => s.projects);
  const members = useStore((s) => s.members);
  const { projectFilter, setProjectFilter } = useUI();

  return (
    <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
      <div className="col-span-2 flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 sm:w-56">
        <Search size={15} className="text-muted" />
        <input
          value={state.q}
          onChange={(e) => setState({ ...state, q: e.target.value })}
          placeholder="Filter tasks…"
          className="w-full bg-transparent text-sm outline-none"
        />
      </div>
      {showProject && (
        <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="sm:w-48" aria-label="Project">
          <option value="all">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      )}
      <Select value={state.assignee} onChange={(e) => setState({ ...state, assignee: e.target.value })} className="sm:w-44" aria-label="Assignee">
        <option value="all">Everyone</option>
        <option value="me">Assigned to me</option>
        <option value="none">Unassigned</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </Select>
      <Select
        value={state.priority}
        onChange={(e) => setState({ ...state, priority: e.target.value as Priority | "all" })}
        className="sm:w-36"
        aria-label="Priority"
      >
        <option value="all">Any priority</option>
        {PRIORITIES.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
