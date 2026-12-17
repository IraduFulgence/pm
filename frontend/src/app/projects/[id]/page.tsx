"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Backlog } from "@/components/agile/Backlog";
import { Insights } from "@/components/agile/Insights";
import { SprintBoard } from "@/components/agile/SprintBoard";
import { Budget } from "@/components/modules/Budget";
import { Gantt } from "@/components/modules/Gantt";
import { Milestones } from "@/components/modules/Milestones";
import { Phases } from "@/components/modules/Phases";
import { Risks } from "@/components/modules/Risks";
import { KanbanBoard } from "@/components/tasks/KanbanBoard";
import { TaskFilterBar, useTaskFilters } from "@/components/tasks/TaskFilters";
import { TaskTable } from "@/components/tasks/TaskTable";
import { Avatar, Badge, Button, Card, Empty, Progress, Stat } from "@/components/ui";
import { methodologyOf } from "@/lib/methodology";
import type { Project } from "@/lib/types";
import { TASK_STATUSES, cn, daysUntil, fmtDate, fmtMoney, pct, projectStatusMeta } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

type Tab = "Board" | "Backlog" | "Phases" | "Overview" | "List" | "Timeline" | "Milestones" | "Insights" | "Budget" | "Risks";

/** The tabs that suit how the project is run. The first one opens by default. */
function tabsFor(project: Project, canManage: boolean): Tab[] {
  const { sprints, phases } = methodologyOf(project);
  return [
    ...(phases ? (["Phases"] as const) : []),
    "Board",
    ...(sprints ? (["Backlog"] as const) : []),
    "Overview",
    "List",
    "Timeline",
    "Milestones",
    ...(phases && !sprints ? [] : (["Insights"] as const)),
    ...(canManage ? (["Budget", "Risks"] as const) : []),
  ];
}

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const s = useStore();
  const { openProjectModal, openNewTask } = useUI();
  const { isAdmin, canManage } = usePermissions();
  const [picked, setTab] = useState<Tab | null>(null);
  const { state, setState, filtered } = useTaskFilters(id);
  const project = s.projects.find((p) => p.id === id);

  if (!project)
    return (
      <Empty
        title="Project not found"
        hint="It may have been deleted, or you aren't assigned to it."
        action={
          <Link href="/projects" className="text-sm text-accent">
            Back to projects
          </Link>
        }
      />
    );

  const st = projectStatusMeta(project.status);
  const methodology = methodologyOf(project);
  const tabs = tabsFor(project, canManage);
  const tab = picked && tabs.includes(picked) ? picked : tabs[0]!;

  return (
    <>
      <Link href="/projects" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ArrowLeft size={14} /> Projects
      </Link>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white" style={{ background: project.color }}>
            {project.key.slice(0, 3)}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{project.name}</h1>
              <Badge className={st.cls}>{st.label}</Badge>
              <Badge className="bg-surface-2 text-muted">{methodology.label}</Badge>
            </div>
            <p className="text-sm text-muted">
              {fmtDate(project.startDate, "MMM d, yyyy")} – {fmtDate(project.dueDate, "MMM d, yyyy")}
            </p>
          </div>
        </div>
        <div className="flex gap-2 sm:ml-auto">
          {canManage && (
            <>
              <Button variant="primary" onClick={() => openNewTask({ projectId: project.id })}>
                <Plus size={16} /> Task
              </Button>
              <Button onClick={() => openProjectModal(project.id)}>
                <Pencil size={14} /> Edit
              </Button>
            </>
          )}
          {isAdmin && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Delete project"
              onClick={() => {
                if (confirm(`Delete “${project.name}” and all of its tasks, milestones, expenses and risks?`)) {
                  s.deleteProject(project.id);
                  router.push("/projects");
                }
              }}
            >
              <Trash2 size={16} />
            </Button>
          )}
        </div>
      </div>

      <div className="scroll-thin -mx-4 mb-5 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm",
                tab === t ? "border-accent font-medium text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === "Overview" && <Overview projectId={project.id} />}
      {tab === "Board" && (
        <>
          <TaskFilterBar state={state} setState={setState} showProject={false} />
          {methodology.sprints ? (
            <SprintBoard projectId={project.id} tasks={filtered} onPlan={() => setTab("Backlog")} />
          ) : (
            <KanbanBoard tasks={filtered} newTask={{ projectId: project.id }} wipLimits={methodology.wip ? project.wipLimits : undefined} showProject={false} />
          )}
        </>
      )}
      {tab === "Backlog" && <Backlog projectId={project.id} />}
      {tab === "Phases" && <Phases projectId={project.id} />}
      {tab === "Insights" && <Insights project={project} />}
      {tab === "List" && (
        <>
          <TaskFilterBar state={state} setState={setState} showProject={false} />
          <TaskTable tasks={filtered} />
        </>
      )}
      {tab === "Timeline" && <Gantt projectId={project.id} />}
      {tab === "Milestones" && <Milestones projectId={project.id} />}
      {tab === "Budget" && <Budget projectId={project.id} />}
      {tab === "Risks" && <Risks projectId={project.id} />}
    </>
  );
}

function Overview({ projectId }: { projectId: string }) {
  const s = useStore();
  const { canManage } = usePermissions();
  const project = s.projects.find((p) => p.id === projectId)!;
  const tasks = s.tasks.filter((t) => t.projectId === projectId);
  const done = tasks.filter((t) => t.status === "done").length;
  const hours = s.timeEntries.filter((e) => tasks.some((t) => t.id === e.taskId)).reduce((a, e) => a + e.hours, 0);
  const estimate = tasks.reduce((a, t) => a + t.estimateHours, 0);
  const spent = s.expenses.filter((e) => e.projectId === projectId).reduce((a, e) => a + e.amount, 0);
  const team = s.members.filter((m) => project.memberIds.includes(m.id));
  const left = daysUntil(project.dueDate);
  const ms = s.milestones.filter((m) => m.projectId === projectId).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <div className="space-y-4">
      <div className={cn("grid grid-cols-2 gap-3", canManage ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        <Stat label="Progress" value={`${pct(done, tasks.length)}%`} hint={`${done} of ${tasks.length} tasks done`} />
        <Stat label="Time" value={`${hours.toFixed(0)}h`} hint={`of ${estimate}h estimated`} />
        {canManage && (
          <Stat label="Budget used" value={`${pct(spent, project.budget)}%`} hint={`${fmtMoney(spent, s.settings.currency)} of ${fmtMoney(project.budget, s.settings.currency)}`} />
        )}
        <Stat
          label="Schedule"
          value={project.status === "completed" ? "Done" : left === null ? "—" : left < 0 ? `${-left}d late` : `${left}d`}
          hint={project.status === "completed" ? "Project completed" : "until due date"}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <h3 className="mb-2 text-sm font-semibold">About</h3>
          <p className="text-sm text-muted">{project.description || "No description yet."}</p>
          <h3 className="mt-5 mb-3 text-sm font-semibold">Status breakdown</h3>
          <div className="flex h-3 overflow-hidden rounded-full bg-surface-2">
            {TASK_STATUSES.map((st) => {
              const n = tasks.filter((t) => t.status === st.id).length;
              return n ? <div key={st.id} className={st.dot} style={{ width: `${(n / tasks.length) * 100}%` }} title={`${st.label}: ${n}`} /> : null;
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {TASK_STATUSES.map((st) => (
              <span key={st.id} className="flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", st.dot)} />
                {st.label} {tasks.filter((t) => t.status === st.id).length}
              </span>
            ))}
          </div>
          <h3 className="mt-5 mb-3 text-sm font-semibold">Milestones</h3>
          {ms.length ? (
            <ul className="space-y-2">
              {ms.map((m) => {
                const linked = tasks.filter((t) => t.milestoneId === m.id);
                const v = pct(linked.filter((t) => t.status === "done").length, linked.length);
                return (
                  <li key={m.id} className="flex items-center gap-3 text-sm">
                    <span className={cn("h-2.5 w-2.5 rotate-45 rounded-[2px]", m.done ? "bg-emerald-500" : "bg-violet-500")} />
                    <span className={cn("min-w-0 flex-1 truncate", m.done && "text-muted line-through")}>{m.title}</span>
                    <span className="hidden w-24 sm:block">
                      <Progress value={m.done ? 100 : v} color={project.color} />
                    </span>
                    <span className="w-16 text-right text-xs text-muted">{fmtDate(m.dueDate)}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">No milestones.</p>
          )}
        </Card>
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-semibold">Team</h3>
          <ul className="space-y-3">
            {team.map((m) => {
              const open = tasks.filter((t) => t.assigneeId === m.id && t.status !== "done").length;
              return (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar member={m} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {m.name} {m.id === project.ownerId && <Badge className="ml-1 bg-accent/10 text-accent">Manager</Badge>}
                    </p>
                    <p className="text-xs text-muted">{m.title}</p>
                  </div>
                  <span className="text-xs text-muted">{open} open</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
