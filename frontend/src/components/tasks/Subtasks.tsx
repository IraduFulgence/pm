"use client";

import { CalendarDays, Plus, X } from "lucide-react";
import { useState } from "react";
import { Avatar, Button, Input, Progress, Select, useSubmit } from "@/components/ui";
import { isOnProject } from "@/lib/permissions";
import type { Task } from "@/lib/types";
import { cn, fmtDate, isOverdue, pct } from "@/lib/utils";
import { useCurrentUser } from "@/store/useAuth";
import { useStore } from "@/store/useStore";

/** Empty controls show on hover or focus with a mouse, always on touch screens */
const UNSET = "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus:opacity-100 text-muted";

/** The parts of a task. Each can have its own assignee and due date; whoever has a part ticks it off. */
export function Subtasks({ task, canWork }: { task: Task; canWork: boolean }) {
  const s = useStore();
  const user = useCurrentUser();
  const { busy, submit } = useSubmit();
  const project = s.projects.find((p) => p.id === task.projectId);
  const team = s.members.filter((m) => project && isOnProject(m.id, project));
  const [title, setTitle] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const done = task.subtasks.filter((x) => x.done).length;

  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="text-sm font-semibold">Subtasks</h3>
        {task.subtasks.length > 0 && (
          <span className="text-xs text-muted">
            {done}/{task.subtasks.length}
          </span>
        )}
      </div>
      {task.subtasks.length > 0 && <Progress value={pct(done, task.subtasks.length)} className="mb-2" />}
      <ul className="space-y-1">
        {task.subtasks.map((st) => {
          const assignee = s.members.find((m) => m.id === st.assigneeId);
          const late = isOverdue(st.dueDate, st.done ? "done" : "todo");
          return (
            <li key={st.id} className="group flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-1 py-1 hover:bg-surface-2">
              <input
                type="checkbox"
                aria-label={`${st.title} done`}
                disabled={!canWork && st.assigneeId !== user?.id}
                checked={st.done}
                onChange={() => s.toggleSubtask(task.id, st.id)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span className={cn("min-w-0 flex-1 text-sm", st.done && "text-muted line-through")}>{st.title}</span>
              {canWork ? (
                <>
                  <Input
                    type="date"
                    aria-label={`Due date of ${st.title}`}
                    value={st.dueDate ?? ""}
                    onChange={(e) => s.updateSubtask(task.id, st.id, { dueDate: e.target.value || null })}
                    className={cn("h-7 w-[8.5rem] px-2 text-xs", late && "text-rose-600", !st.dueDate && UNSET)}
                  />
                  <Select
                    aria-label={`Assignee of ${st.title}`}
                    value={st.assigneeId ?? ""}
                    onChange={(e) => s.updateSubtask(task.id, st.id, { assigneeId: e.target.value || null })}
                    className={cn("h-7 w-32 px-2 text-xs", !st.assigneeId && UNSET)}
                  >
                    <option value="">Unassigned</option>
                    {team.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                  <button onClick={() => s.deleteSubtask(task.id, st.id)} className="text-muted sm:opacity-0 sm:group-hover:opacity-100" aria-label={`Remove ${st.title}`}>
                    <X size={14} />
                  </button>
                </>
              ) : (
                <>
                  {st.dueDate && (
                    <span className={cn("flex items-center gap-1 text-xs text-muted", late && "font-medium text-rose-600")}>
                      <CalendarDays size={12} /> {fmtDate(st.dueDate)}
                    </span>
                  )}
                  {assignee && (
                    <span title={assignee.name}>
                      <Avatar member={assignee} size={20} />
                    </span>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {canWork && (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            void submit(
              () => s.addSubtask(task.id, { title: title.trim(), assigneeId: assigneeId || null, dueDate: dueDate || null }),
              () => {
                setTitle("");
                setDueDate("");
              },
            );
          }}
        >
          <Input value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} placeholder="Add a subtask" className="min-w-40 flex-1" />
          <Select aria-label="Assign the new subtask" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className="w-36">
            <option value="">Unassigned</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
          <Input type="date" aria-label="Due date of the new subtask" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-36" />
          <Button type="submit" size="icon" disabled={busy} aria-label="Add subtask">
            <Plus size={16} />
          </Button>
        </form>
      )}
    </section>
  );
}
