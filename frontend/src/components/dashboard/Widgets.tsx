"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { AlertTriangle, CheckCircle2, Clock, Flag, FolderKanban, ListTodo } from "lucide-react";
import { Avatar, Badge, Progress, Stat } from "@/components/ui";
import type { WidgetId } from "@/lib/types";
import { TASK_STATUSES, cn, daysUntil, fmtDate, isOverdue, pct, priorityMeta, priorityRank, riskScore, riskSeverity } from "@/lib/utils";
import { taskKeyOf, useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export const WIDGETS: Record<WidgetId, { title: string; span: string; render: () => React.ReactNode }> = {
  stats: { title: "Overview", span: "md:col-span-2 xl:col-span-3", render: () => <StatsWidget /> },
  myTasks: { title: "My tasks", span: "", render: () => <MyTasksWidget /> },
  statusChart: { title: "Tasks by status", span: "", render: () => <StatusChartWidget /> },
  upcoming: { title: "Upcoming deadlines", span: "", render: () => <UpcomingWidget /> },
  projects: { title: "Project progress", span: "", render: () => <ProjectsWidget /> },
  workload: { title: "Team workload", span: "", render: () => <WorkloadWidget /> },
  risks: { title: "Open risks & issues", span: "", render: () => <RisksWidget /> },
  activity: { title: "Recent activity", span: "", render: () => <ActivityWidget /> },
};

function StatsWidget() {
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const entries = useStore((s) => s.timeEntries);
  const open = tasks.filter((t) => t.status !== "done");
  const overdue = tasks.filter((t) => isOverdue(t.dueDate, t.status));
  const doneWeek = tasks.filter((t) => t.completedAt && (daysUntil(t.completedAt.slice(0, 10)) ?? -99) >= -7);
  const hoursWeek = entries.filter((e) => (daysUntil(e.date) ?? -99) >= -7).reduce((a, e) => a + e.hours, 0);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Active projects" value={projects.filter((p) => p.status === "active").length} hint={`${projects.length} total`} icon={<FolderKanban size={16} />} />
      <Stat label="Open tasks" value={open.length} hint={<span className={overdue.length ? "text-rose-600" : ""}>{overdue.length} overdue</span>} icon={<ListTodo size={16} />} />
      <Stat label="Completed (7d)" value={doneWeek.length} hint="tasks moved to Done" icon={<CheckCircle2 size={16} />} />
      <Stat label="Hours logged (7d)" value={hoursWeek.toFixed(1)} hint="across the team" icon={<Clock size={16} />} />
    </div>
  );
}

function MyTasksWidget() {
  const me = useStore((s) => s.settings.currentUserId);
  const projects = useStore((s) => s.projects);
  const tasks = useStore((s) => s.tasks)
    .filter((t) => t.assigneeId === me && t.status !== "done")
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"))
    .slice(0, 6);
  const openTask = useUI((s) => s.openTask);
  if (!tasks.length) return <p className="text-sm text-muted">Nothing assigned to you. 🎉</p>;
  return (
    <ul className="-mx-2 space-y-0.5">
      {tasks.map((t) => (
        <li key={t.id}>
          <button onClick={() => openTask(t.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-2">
            <Badge className={priorityMeta(t.priority).cls}>{priorityMeta(t.priority).label}</Badge>
            <span className="truncate">{t.title}</span>
            <span className={cn("ml-auto shrink-0 text-xs", isOverdue(t.dueDate, t.status) ? "text-rose-600" : "text-muted")}>{fmtDate(t.dueDate)}</span>
          </button>
        </li>
      ))}
      <li className="px-2 pt-1 text-xs text-muted">
        {projects.length ? <Link href="/tasks" className="hover:text-accent">View all →</Link> : null}
      </li>
    </ul>
  );
}

function StatusChartWidget() {
  const tasks = useStore((s) => s.tasks);
  const max = Math.max(1, ...TASK_STATUSES.map((s) => tasks.filter((t) => t.status === s.id).length));
  return (
    <div className="space-y-2.5">
      {TASK_STATUSES.map((s) => {
        const n = tasks.filter((t) => t.status === s.id).length;
        return (
          <div key={s.id} className="flex items-center gap-3 text-sm">
            <span className="w-24 shrink-0 text-muted">{s.label}</span>
            <div className="h-5 flex-1 overflow-hidden rounded bg-surface-2">
              <div className={cn("h-full rounded", s.dot)} style={{ width: `${(n / max) * 100}%` }} />
            </div>
            <span className="w-6 text-right tabular-nums">{n}</span>
          </div>
        );
      })}
    </div>
  );
}

function UpcomingWidget() {
  const tasks = useStore((s) => s.tasks);
  const milestones = useStore((s) => s.milestones);
  const projects = useStore((s) => s.projects);
  const openTask = useUI((s) => s.openTask);
  const items = [
    ...tasks
      .filter((t) => t.status !== "done" && t.dueDate && (daysUntil(t.dueDate) ?? 99) <= 14)
      .map((t) => ({ kind: "task" as const, id: t.id, title: t.title, date: t.dueDate!, sub: taskKeyOf(t, projects) })),
    ...milestones
      .filter((m) => !m.done && (daysUntil(m.dueDate) ?? 99) <= 30)
      .map((m) => ({ kind: "milestone" as const, id: m.id, title: m.title, date: m.dueDate, sub: projects.find((p) => p.id === m.projectId)?.name ?? "" })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 7);
  if (!items.length) return <p className="text-sm text-muted">No deadlines in the next two weeks.</p>;
  return (
    <ul className="-mx-2 space-y-0.5">
      {items.map((i) => {
        const n = daysUntil(i.date)!;
        return (
          <li key={i.kind + i.id}>
            <button
              onClick={() => i.kind === "task" && openTask(i.id)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-2"
            >
              {i.kind === "milestone" ? <Flag size={14} className="shrink-0 text-violet-500" /> : <ListTodo size={14} className="shrink-0 text-muted" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{i.title}</span>
                <span className="block truncate text-[11px] text-muted">{i.sub}</span>
              </span>
              <span className={cn("shrink-0 text-xs", n < 0 ? "font-medium text-rose-600" : n <= 2 ? "text-amber-600" : "text-muted")}>
                {n < 0 ? `${-n}d overdue` : n === 0 ? "Today" : n === 1 ? "Tomorrow" : fmtDate(i.date)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ProjectsWidget() {
  const projects = useStore((s) => s.projects).filter((p) => p.status !== "completed");
  const tasks = useStore((s) => s.tasks);
  return (
    <ul className="space-y-3">
      {projects.map((p) => {
        const pt = tasks.filter((t) => t.projectId === p.id);
        const v = pct(pt.filter((t) => t.status === "done").length, pt.length);
        return (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`} className="group block">
              <div className="mb-1 flex items-center gap-2 text-sm">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
                <span className="truncate group-hover:text-accent">{p.name}</span>
                <span className="ml-auto text-xs text-muted">{v}%</span>
              </div>
              <Progress value={v} color={p.color} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function WorkloadWidget() {
  const members = useStore((s) => s.members);
  const tasks = useStore((s) => s.tasks);
  return (
    <ul className="space-y-3">
      {members.map((m) => {
        const open = tasks.filter((t) => t.assigneeId === m.id && t.status !== "done");
        const hours = open.reduce((a, t) => a + t.estimateHours, 0);
        const load = pct(hours, m.capacityHours * 2); // two-week horizon
        return (
          <li key={m.id} className="flex items-center gap-3">
            <Avatar member={m} size={28} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-sm">
                <span className="truncate">{m.name}</span>
                <span className="text-xs text-muted">
                  {open.length} tasks · {hours}h
                </span>
              </div>
              <Progress value={load} className="mt-1" color={load > 100 ? "#ef4444" : load > 80 ? "#f59e0b" : "#10b981"} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function RisksWidget() {
  const risks = useStore((s) => s.risks)
    .filter((r) => r.status !== "closed")
    .sort((a, b) => riskScore(b.probability, b.impact) - riskScore(a.probability, a.impact))
    .slice(0, 5);
  if (!risks.length) return <p className="text-sm text-muted">No open risks.</p>;
  return (
    <ul className="space-y-2">
      {risks.map((r) => {
        const sev = riskSeverity(riskScore(r.probability, r.impact));
        return (
          <li key={r.id}>
            <Link href="/risks" className="flex items-center gap-2 text-sm hover:text-accent">
              <AlertTriangle size={14} className={r.kind === "issue" ? "text-rose-500" : "text-amber-500"} />
              <span className="truncate">{r.title}</span>
              <Badge className={cn("ml-auto", sev.cls)}>{sev.label}</Badge>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActivityWidget() {
  const activities = useStore((s) => s.activities).slice(0, 6);
  const members = useStore((s) => s.members);
  return (
    <ul className="space-y-3">
      {activities.map((a) => {
        const m = members.find((x) => x.id === a.memberId);
        return (
          <li key={a.id} className="flex gap-2.5 text-sm">
            <Avatar member={m} size={24} />
            <div className="min-w-0">
              <p className="leading-snug">
                <span className="font-medium">{m?.name.split(" ")[0] ?? "Platform or former member"}</span> <span className="text-muted">{a.message}</span>
              </p>
              <p className="text-[11px] text-muted">{formatDistanceToNow(new Date(a.at), { addSuffix: true })}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
