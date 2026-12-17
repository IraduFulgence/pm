"use client";

import { ArrowDown, ArrowUp, CheckCircle2, Circle } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar, Badge, Empty } from "@/components/ui";
import type { Task } from "@/lib/types";
import { TASK_STATUSES, cn, fmtDate, isOverdue, priorityMeta, priorityRank, statusDot, statusLabel } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { taskKeyOf, useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

type SortKey = "title" | "status" | "priority" | "dueDate" | "assignee";

/** Responsive task list: a sortable table on desktop, compact rows on mobile. Optionally grouped by status. */
export function TaskTable({ tasks, grouped = true }: { tasks: Task[]; grouped?: boolean }) {
  const projects = useStore((s) => s.projects);
  const members = useStore((s) => s.members);
  const { canWorkOn } = usePermissions();
  const updateTask = useStore((s) => s.updateTask);
  const openTask = useUI((s) => s.openTask);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "priority", dir: 1 });

  const sorted = useMemo(() => {
    const statusIdx = (t: Task) => TASK_STATUSES.findIndex((s) => s.id === t.status);
    const name = (t: Task) => members.find((m) => m.id === t.assigneeId)?.name ?? "~";
    const val = (t: Task): string | number => {
      switch (sort.key) {
        case "title":
          return t.title.toLowerCase();
        case "status":
          return statusIdx(t);
        case "priority":
          return priorityRank[t.priority];
        case "dueDate":
          return t.dueDate ?? "9999";
        case "assignee":
          return name(t);
      }
    };
    return [...tasks].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir);
  }, [tasks, sort, members]);

  if (!tasks.length) return <Empty title="No tasks match" hint="Try changing the filters or create a new task." />;

  const groups = grouped
    ? TASK_STATUSES.map((s) => ({ id: s.id, label: s.label, dot: s.dot, items: sorted.filter((t) => t.status === s.id) })).filter((g) => g.items.length)
    : [{ id: "all", label: "", dot: "", items: sorted }];

  const Th = ({ k, children, className }: { k: SortKey; children: string; className?: string }) => (
    <th className={cn("px-3 py-2 text-left font-medium", className)}>
      <button className="inline-flex items-center gap-1 hover:text-fg" onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? ((-s.dir) as 1 | -1) : 1 }))}>
        {children}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
      </button>
    </th>
  );

  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.id} className="overflow-hidden rounded-xl border border-line bg-surface">
          {grouped && (
            <div className="flex items-center gap-2 border-b border-line bg-surface-2/50 px-3 py-2 text-sm font-semibold">
              <span className={cn("h-2 w-2 rounded-full", g.dot)} />
              {g.label}
              <span className="text-xs font-normal text-muted">{g.items.length}</span>
            </div>
          )}

          {/* Desktop table */}
          <table className="hidden w-full text-sm md:table">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th className="w-8" />
                <Th k="title">Task</Th>
                {!grouped && <Th k="status">Status</Th>}
                <Th k="priority" className="w-28">Priority</Th>
                <Th k="assignee" className="w-44">Assignee</Th>
                <Th k="dueDate" className="w-28">Due</Th>
              </tr>
            </thead>
            <tbody>
              {g.items.map((t) => {
                const a = members.find((m) => m.id === t.assigneeId);
                const pr = priorityMeta(t.priority);
                return (
                  <tr key={t.id} onClick={() => openTask(t.id)} className="cursor-pointer border-b border-line last:border-0 hover:bg-surface-2/60">
                    <td className="pl-3">
                      <DoneToggle task={t} disabled={!canWorkOn(t)} onToggle={() => updateTask(t.id, { status: t.status === "done" ? "todo" : "done" })} />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-muted">{taskKeyOf(t, projects)}</span>
                        <span className={cn("truncate", t.status === "done" && "text-muted line-through")}>{t.title}</span>
                      </div>
                    </td>
                    {!grouped && (
                      <td className="px-3">
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <span className={cn("h-2 w-2 rounded-full", statusDot(t.status))} />
                          {statusLabel(t.status)}
                        </span>
                      </td>
                    )}
                    <td className="px-3">
                      <Badge className={pr.cls}>{pr.label}</Badge>
                    </td>
                    <td className="px-3">
                      <span className="flex items-center gap-2 text-xs">
                        <Avatar member={a} size={22} />
                        <span className="truncate">{a?.name ?? "Unassigned"}</span>
                      </span>
                    </td>
                    <td className={cn("px-3 text-xs", isOverdue(t.dueDate, t.status) ? "font-medium text-rose-600 dark:text-rose-400" : "text-muted")}>
                      {fmtDate(t.dueDate)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Mobile rows */}
          <ul className="divide-y divide-line md:hidden">
            {g.items.map((t) => {
              const a = members.find((m) => m.id === t.assigneeId);
              const pr = priorityMeta(t.priority);
              return (
                <li key={t.id} className="flex items-start gap-3 px-3 py-3" onClick={() => openTask(t.id)}>
                  <DoneToggle task={t} disabled={!canWorkOn(t)} onToggle={() => updateTask(t.id, { status: t.status === "done" ? "todo" : "done" })} />
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm leading-snug", t.status === "done" && "text-muted line-through")}>{t.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                      <span className="font-mono">{taskKeyOf(t, projects)}</span>
                      <Badge className={pr.cls}>{pr.label}</Badge>
                      {t.dueDate && <span className={cn(isOverdue(t.dueDate, t.status) && "font-medium text-rose-600")}>{fmtDate(t.dueDate)}</span>}
                    </div>
                  </div>
                  <Avatar member={a} size={26} />
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function DoneToggle({ task, disabled, onToggle }: { task: Task; disabled: boolean; onToggle: () => void }) {
  return (
    <button
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      aria-label={task.status === "done" ? "Mark as not done" : "Mark as done"}
      className="mt-0.5 text-muted enabled:hover:text-emerald-500 disabled:opacity-50"
    >
      {task.status === "done" ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} />}
    </button>
  );
}
