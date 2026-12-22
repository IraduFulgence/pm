"use client";

import { CalendarDays, CheckSquare, Eye, MessageSquare, Paperclip } from "lucide-react";
import { TaskTypeIcon } from "@/components/tasks/TaskTypeIcon";
import { Avatar, Badge } from "@/components/ui";
import type { Task } from "@/lib/types";
import { cn, daysUntil, fmtDate, isOverdue, priorityMeta } from "@/lib/utils";
import { useStore, taskKeyOf } from "@/store/useStore";

export function TaskCard({ task, dragging, overlay, showProject = true }: { task: Task; dragging?: boolean; overlay?: boolean; showProject?: boolean }) {
  const projects = useStore((s) => s.projects);
  const assignee = useStore((s) => s.members.find((m) => m.id === task.assigneeId));
  const reviewer = useStore((s) => (task.status === "review" ? s.members.find((m) => m.id === task.reviewerId) : undefined));
  const project = projects.find((p) => p.id === task.projectId);
  const pr = priorityMeta(task.priority);
  const overdue = isOverdue(task.dueDate, task.status);
  const dueSoon = !overdue && task.status !== "done" && (daysUntil(task.dueDate) ?? 99) <= 2;
  const subDone = task.subtasks.filter((s) => s.done).length;

  return (
    <div
      className={cn(
        "group select-none rounded-lg border border-line bg-surface p-3 text-left shadow-[0_1px_0_rgba(0,0,0,0.03)] transition-shadow",
        dragging && "opacity-40",
        overlay && "rotate-[1.5deg] cursor-grabbing shadow-xl ring-2 ring-accent/40",
        !overlay && "hover:shadow-md",
      )}
    >
      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-muted">
        {showProject && project && <span className="h-2 w-2 rounded-sm" style={{ background: project.color }} />}
        <TaskTypeIcon type={task.type} size={13} />
        <span className="font-mono">{taskKeyOf(task, projects)}</span>
        <Badge className={cn("ml-auto", pr.cls)}>{pr.label}</Badge>
      </div>
      <p className={cn("text-sm font-medium leading-snug", task.status === "done" && "text-muted line-through")}>{task.title}</p>
      {task.labels.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.map((l) => (
            <Badge key={l} className="bg-surface-2 text-muted">
              {l}
            </Badge>
          ))}
        </div>
      )}
      <div className="mt-2.5 flex items-center gap-3 text-[11px] text-muted">
        {task.dueDate && (
          <span className={cn("flex items-center gap-1", overdue && "font-medium text-rose-600 dark:text-rose-400", dueSoon && "text-amber-600 dark:text-amber-400")}>
            <CalendarDays size={12} />
            {fmtDate(task.dueDate)}
          </span>
        )}
        {task.subtasks.length > 0 && (
          <span className="flex items-center gap-1">
            <CheckSquare size={12} />
            {subDone}/{task.subtasks.length}
          </span>
        )}
        {task.comments.length > 0 && (
          <span className="flex items-center gap-1">
            <MessageSquare size={12} />
            {task.comments.length}
          </span>
        )}
        {task.attachments.length > 0 && (
          <span className="flex items-center gap-1" title="Files">
            <Paperclip size={12} />
            {task.attachments.length}
          </span>
        )}
        {reviewer && (
          <span className="flex min-w-0 items-center gap-1 text-violet-600 dark:text-violet-400" title={`Waiting for review by ${reviewer.name}`}>
            <Eye size={12} className="shrink-0" />
            <span className="truncate">{reviewer.name.split(" ")[0]}</span>
          </span>
        )}
        {task.storyPoints !== null && (
          <span title="Story points" className="rounded bg-surface-2 px-1.5 font-medium text-fg">
            {task.storyPoints}
          </span>
        )}
        <span className="ml-auto">
          <Avatar member={assignee} size={22} />
        </span>
      </div>
    </div>
  );
}
