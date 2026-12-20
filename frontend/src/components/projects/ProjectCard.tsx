"use client";

import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { AvatarStack, Badge, Progress } from "@/components/ui";
import type { Project } from "@/lib/types";
import { methodologyOf } from "@/lib/methodology";
import { daysUntil, fmtDate, pct, projectStatusMeta } from "@/lib/utils";
import { useStore } from "@/store/useStore";

export function useProjectStats(projectId: string) {
  const tasks = useStore((s) => s.tasks).filter((t) => t.projectId === projectId);
  const done = tasks.filter((t) => t.status === "done").length;
  return { total: tasks.length, done, progress: pct(done, tasks.length) };
}

export function ProjectCard({ project }: { project: Project }) {
  const members = useStore((s) => s.members).filter((m) => project.memberIds.includes(m.id));
  const { total, done, progress } = useProjectStats(project.id);
  const st = projectStatusMeta(project.status);
  const left = daysUntil(project.dueDate);

  return (
    <Link href={`/projects/${project.id}`} className="group flex flex-col rounded-xl border border-line bg-surface p-4 transition-shadow hover:shadow-md">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ background: project.color }}>
          {project.key.slice(0, 3)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold group-hover:text-accent">{project.name}</h3>
          <p className="line-clamp-2 text-xs text-muted">{project.description}</p>
        </div>
        {project.deletionRequestedAt ? <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400">Deletion requested</Badge> : <Badge className={st.cls}>{st.label}</Badge>}
      </div>
      <div className="mt-4 flex items-center justify-between text-xs text-muted">
        <span>
          {methodologyOf(project).label}, {done}/{total} tasks
        </span>
        <span className="font-medium text-fg">{progress}%</span>
      </div>
      <Progress value={progress} color={project.color} className="mt-1.5" />
      <div className="mt-4 flex items-center justify-between">
        <AvatarStack members={members} size={24} />
        <span className="flex items-center gap-1 text-xs text-muted">
          <CalendarDays size={13} />
          {fmtDate(project.dueDate)}
          {project.status !== "completed" && left !== null && (
            <span className={left < 0 ? "text-rose-600" : ""}>· {left < 0 ? `${-left}d late` : `${left}d left`}</span>
          )}
        </span>
      </div>
    </Link>
  );
}
