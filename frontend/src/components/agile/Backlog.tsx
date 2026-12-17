"use client";

import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { GripVertical, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { TaskTypeIcon } from "@/components/tasks/TaskTypeIcon";
import { Avatar, Badge, Button, Select } from "@/components/ui";
import { POINTS, openSprints, sumPoints, velocity } from "@/lib/methodology";
import type { Sprint, Task } from "@/lib/types";
import { cn, fmtDate, priorityMeta, priorityRank, statusLabel } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { taskKeyOf, useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";
import { CompleteSprintModal, SprintModal } from "./SprintModals";

const BACKLOG = "backlog";

/** Sprint planning: estimate tasks and move them between the product backlog and sprints. */
export function Backlog({ projectId }: { projectId: string }) {
  const s = useStore();
  const openNewTask = useUI((u) => u.openNewTask);
  const { canManage } = usePermissions();
  const [editing, setEditing] = useState<Sprint | "new" | null>(null);
  const [completing, setCompleting] = useState<Sprint | null>(null);
  const [dragging, setDragging] = useState<Task | null>(null);

  const sprints = openSprints(projectId, s.sprints);
  const active = sprints.find((x) => x.status === "active");
  const tasks = s.tasks.filter((t) => t.projectId === projectId).sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.number - b.number);
  const backlog = tasks.filter((t) => !t.sprintId && t.status !== "done");
  const speed = velocity(projectId, s.sprints);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );
  const onDragEnd = ({ active: item, over }: DragEndEvent) => {
    setDragging(null);
    if (over) s.updateTask(String(item.id), { sprintId: over.id === BACKLOG ? null : String(over.id) });
  };

  const rows = (list: Task[]) => list.map((t) => <Row key={t.id} task={t} sprints={sprints} />);

  return (
    <DndContext sensors={sensors} onDragStart={({ active: a }) => setDragging(tasks.find((t) => t.id === a.id) ?? null)} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {speed === null ? "Velocity appears after the first completed sprint." : `The team finishes about ${Math.round(speed)} points per sprint.`}
          {canManage && " Drag tasks by their handle to plan them."}
        </p>
        {canManage && (
          <Button onClick={() => setEditing("new")}>
            <Plus size={16} /> New sprint
          </Button>
        )}
      </div>

      <div className="space-y-4">
        {sprints.map((sp) => {
          const list = tasks.filter((t) => t.sprintId === sp.id);
          const points = sumPoints(list);
          return (
            <Section
              key={sp.id}
              id={sp.id}
              title={sp.name}
              badge={sp.status === "active" ? <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">Active</Badge> : undefined}
              meta={`${fmtDate(sp.startDate)} to ${fmtDate(sp.endDate)}`}
              count={list.length}
              points={points}
              over={speed !== null && sp.status === "planned" && points > speed * 1.2}
              goal={sp.goal}
              empty={canManage ? "Drag tasks here to plan this sprint." : "Nothing planned yet."}
              actions={
                canManage && (
                  <>
                    {sp.status === "active" ? (
                      <Button size="sm" onClick={() => setCompleting(sp)}>
                        Complete sprint
                      </Button>
                    ) : (
                      <Button size="sm" disabled={!list.length || !!active} title={active ? `Complete ${active.name} first` : undefined} onClick={() => s.startSprint(sp.id)}>
                        <Play size={12} /> Start sprint
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Edit ${sp.name}`} onClick={() => setEditing(sp)}>
                      <Pencil size={14} />
                    </Button>
                    {sp.status === "planned" && (
                      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Delete ${sp.name}`} onClick={() => confirm(`Delete ${sp.name}? Its tasks go back to the backlog.`) && s.deleteSprint(sp.id)}>
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </>
                )
              }
            >
              {rows(list)}
            </Section>
          );
        })}
        <Section
          id={BACKLOG}
          title="Backlog"
          meta="Not planned yet"
          count={backlog.length}
          points={sumPoints(backlog)}
          empty="The backlog is empty."
          actions={
            canManage && (
              <Button size="sm" onClick={() => openNewTask({ projectId, status: "backlog" })}>
                <Plus size={14} /> Add task
              </Button>
            )
          }
        >
          {rows(backlog)}
        </Section>
      </div>

      <DragOverlay>{dragging && <div className="truncate rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-xl">{dragging.title}</div>}</DragOverlay>
      {editing && <SprintModal projectId={projectId} sprint={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {completing && <CompleteSprintModal sprint={completing} onClose={() => setCompleting(null)} />}
    </DndContext>
  );
}

function Section({
  id,
  title,
  badge,
  meta,
  goal,
  count,
  points,
  over,
  empty,
  actions,
  children,
}: {
  id: string;
  title: string;
  badge?: ReactNode;
  meta: string;
  goal?: string;
  count: number;
  points: number;
  over?: boolean;
  empty: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section ref={setNodeRef} aria-label={title} className={cn("rounded-xl border bg-surface transition-colors", isOver ? "border-accent" : "border-line")}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            {title} {badge}
          </h3>
          <p className="text-xs text-muted">
            {meta}, {count} {count === 1 ? "task" : "tasks"}, {points} points
            {over && <span className="text-amber-700 dark:text-amber-400"> (more than the team usually finishes)</span>}
          </p>
          {goal && <p className="mt-0.5 text-xs">{goal}</p>}
        </div>
        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </header>
      {count ? <ul className="divide-y divide-line">{children}</ul> : <p className="px-3 py-5 text-center text-sm text-muted">{empty}</p>}
    </section>
  );
}

function Row({ task, sprints }: { task: Task; sprints: Sprint[] }) {
  const s = useStore();
  const openTask = useUI((u) => u.openTask);
  const { canManage } = usePermissions();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: task.id, disabled: !canManage });
  const pr = priorityMeta(task.priority);
  return (
    <li ref={setNodeRef} className={cn("flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-3 py-2 sm:flex-nowrap", isDragging && "opacity-40")}>
      {canManage && (
        <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Drag ${task.title}`} className="-ml-1 cursor-grab touch-none rounded p-0.5 text-muted hover:bg-surface-2">
          <GripVertical size={14} />
        </button>
      )}
      <TaskTypeIcon type={task.type} />
      <button onClick={() => openTask(task.id)} className="flex min-w-0 flex-1 basis-40 items-center gap-2 text-left text-sm hover:text-accent">
        <span className="shrink-0 font-mono text-[11px] text-muted">{taskKeyOf(task, s.projects)}</span>
        <span className={cn("truncate", task.status === "done" && "text-muted line-through")}>{task.title}</span>
      </button>
      {task.sprintId && <span className="hidden shrink-0 text-xs text-muted md:inline">{statusLabel(task.status)}</span>}
      <Badge className={pr.cls}>{pr.label}</Badge>
      <Avatar member={s.members.find((m) => m.id === task.assigneeId)} size={22} />
      <Select
        disabled={!canManage}
        value={task.storyPoints ?? ""}
        onChange={(e) => s.updateTask(task.id, { storyPoints: Number(e.target.value) || null })}
        aria-label={`Story points for ${task.title}`}
        className="h-8 w-20 px-2 pr-1 text-xs"
      >
        <option value="">– pts</option>
        {POINTS.map((p) => (
          <option key={p} value={p}>
            {p} pts
          </option>
        ))}
      </Select>
      {canManage && (
        <Select value={task.sprintId ?? ""} onChange={(e) => s.updateTask(task.id, { sprintId: e.target.value || null })} aria-label={`Sprint for ${task.title}`} className="h-8 w-28 px-2 pr-1 text-xs">
          <option value="">Backlog</option>
          {sprints.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      )}
    </li>
  );
}
