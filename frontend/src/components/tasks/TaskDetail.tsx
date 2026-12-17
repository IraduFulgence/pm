"use client";

import { formatDistanceToNow } from "date-fns";
import { Play, Plus, Square, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Avatar, Button, Drawer, Field, Input, Progress, Select, Textarea, useSubmit } from "@/components/ui";
import type { Priority, Task, TaskStatus, TaskType } from "@/lib/types";
import { POINTS, TASK_TYPES, methodologyOf, openSprints, phasesOf } from "@/lib/methodology";
import { isOnProject } from "@/lib/permissions";
import { TaskTypeIcon } from "@/components/tasks/TaskTypeIcon";
import { PRIORITIES, TASK_STATUSES, cn, pct, statusDot, toISODate } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { taskKeyOf, useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export function TaskDetail() {
  const { openTaskId, openTask } = useUI();
  const task = useStore((s) => s.tasks.find((t) => t.id === openTaskId));
  const close = () => openTask(null);
  return (
    <Drawer open={!!task} onClose={close} label="Task details">
      {task && <TaskDetailBody key={task.id} task={task} onClose={close} />}
    </Drawer>
  );
}

function TaskDetailBody({ task, onClose }: { task: Task; onClose: () => void }) {
  const s = useStore();
  const project = s.projects.find((p) => p.id === task.projectId);
  const milestones = s.milestones.filter((m) => m.projectId === task.projectId);
  const logged = s.timeEntries.filter((e) => e.taskId === task.id).reduce((a, e) => a + e.hours, 0);
  const { canManage, canWorkOn } = usePermissions();
  const canWork = canWorkOn(task);
  // Only the project team can be assigned, since other staff can't see the project
  const assignees = s.members.filter((m) => m.id === task.assigneeId || (project && isOnProject(m.id, project)));
  const methodology = methodologyOf(project);
  // A finished task keeps the completed sprint it was done in
  const sprints = [...s.sprints.filter((x) => x.id === task.sprintId && x.status === "completed"), ...openSprints(task.projectId, s.sprints)];
  // Taking a task out of its sprint is planning, so staff don't get the Backlog status there
  const statuses = TASK_STATUSES.filter((x) => x.id !== "backlog" || !task.sprintId || canManage);
  const timerOn = s.timer?.taskId === task.id;
  const update = (patch: Partial<Task>) => s.updateTask(task.id, patch);

  // The title is edited here, so it can be empty for a moment while retyping
  const [title, setTitle] = useState<string | null>(null);
  const { busy, submit } = useSubmit();
  const [newSub, setNewSub] = useState("");
  const [comment, setComment] = useState("");
  const [logHours, setLogHours] = useState("");
  const subDone = task.subtasks.filter((x) => x.done).length;

  return (
    <>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: project?.color }} />
        <TaskTypeIcon type={task.type} />
        <span className="font-mono text-xs text-muted">{taskKeyOf(task, s.projects)}</span>
        <span className="truncate text-xs text-muted">· {project?.name}</span>
        <div className="ml-auto flex items-center gap-1">
          {canWork && (
            <Button size="sm" variant={timerOn ? "danger" : "secondary"} onClick={() => (timerOn ? s.stopTimer() : s.startTimer(task.id))}>
              {timerOn ? <Square size={12} className="fill-current" /> : <Play size={12} />}
              {timerOn ? "Stop" : "Start timer"}
            </Button>
          )}
          {canManage && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Delete task"
              onClick={() => {
                if (confirm("Delete this task?")) {
                  s.deleteTask(task.id);
                  onClose();
                }
              }}
            >
              <Trash2 size={16} />
            </Button>
          )}
          <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close">
            <X size={18} />
          </Button>
        </div>
      </div>

      <div className="scroll-thin flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {!canWork && <p className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">View only. You can update tasks that are assigned to you.</p>}
        <textarea
          readOnly={!canManage}
          aria-label="Task title"
          value={title ?? task.title}
          maxLength={300}
          onChange={(e) => {
            setTitle(e.target.value);
            if (e.target.value.trim()) update({ title: e.target.value });
          }}
          onBlur={() => setTitle(null)}
          rows={1}
          className="w-full resize-none bg-transparent text-lg font-semibold leading-snug outline-none [field-sizing:content]"
        />

        {/* Quick status chips: a tap-friendly way to move tasks on mobile */}
        <div className="scroll-thin -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {statuses.map((st) => (
            <button
              key={st.id}
              disabled={!canWork}
              onClick={() => update({ status: st.id })}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
                task.status === st.id ? "border-accent bg-accent/10 font-medium text-fg" : "border-line text-muted hover:text-fg",
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", st.dot)} />
              {st.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Field label="Status">
            <Select disabled={!canWork} value={task.status} onChange={(e) => update({ status: e.target.value as TaskStatus })}>
              {statuses.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset disabled={!canManage} className="contents">
            <Field label="Priority">
              <Select value={task.priority} onChange={(e) => update({ priority: e.target.value as Priority })}>
                {PRIORITIES.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Type">
              <Select value={task.type} onChange={(e) => update({ type: e.target.value as TaskType })}>
                {TASK_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Assignee">
              <Select value={task.assigneeId ?? ""} onChange={(e) => update({ assigneeId: e.target.value || null })}>
                <option value="">Unassigned</option>
                {assignees.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Project">
              <Select
                value={task.projectId}
                onChange={(e) => {
                  const next = s.projects.find((p) => p.id === e.target.value)!;
                  const keep = task.assigneeId && isOnProject(task.assigneeId, next);
                  update({ projectId: next.id, assigneeId: keep ? task.assigneeId : null });
                }}
              >
                {s.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            {methodology.sprints && (
              <>
                <Field label="Story points">
                  <Select value={task.storyPoints ?? ""} onChange={(e) => update({ storyPoints: Number(e.target.value) || null })}>
                    <option value="">Not estimated</option>
                    {POINTS.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Sprint">
                  <Select value={task.sprintId ?? ""} onChange={(e) => update({ sprintId: e.target.value || null })}>
                    <option value="">Backlog</option>
                    {sprints.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            )}
            {methodology.phases && (
              <Field label="Phase">
                <Select value={task.phaseId ?? ""} onChange={(e) => update({ phaseId: e.target.value || null })}>
                  <option value="">None</option>
                  {phasesOf(task.projectId, s.phases)
                    .filter((p) => !p.approvedAt || p.id === task.phaseId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </Select>
              </Field>
            )}
            <Field label="Start date">
              <Input type="date" value={task.startDate ?? ""} onChange={(e) => update({ startDate: e.target.value || null })} />
            </Field>
            <Field label="Due date">
              <Input type="date" value={task.dueDate ?? ""} onChange={(e) => update({ dueDate: e.target.value || null })} />
            </Field>
            <Field label="Milestone">
              <Select value={task.milestoneId ?? ""} onChange={(e) => update({ milestoneId: e.target.value || null })}>
                <option value="">None</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Estimate (hours)">
              <Input type="number" min={0} step={0.5} value={task.estimateHours} onChange={(e) => update({ estimateHours: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Labels (comma separated)" className="col-span-2">
              <Input
                defaultValue={task.labels.join(", ")}
                onBlur={(e) =>
                  update({
                    labels: e.target.value
                      .split(",")
                      .map((x) => x.trim().toLowerCase())
                      .filter(Boolean),
                  })
                }
              />
            </Field>
            <Field label="Description" className="col-span-2">
              <Textarea rows={4} placeholder="Add more detail…" value={task.description} onChange={(e) => update({ description: e.target.value })} />
            </Field>
          </fieldset>
        </div>

        {/* Subtasks */}
        <section className="mt-6">
          <div className="mb-2 flex items-center gap-2">
            <h3 className="text-sm font-semibold">Subtasks</h3>
            {task.subtasks.length > 0 && (
              <span className="text-xs text-muted">
                {subDone}/{task.subtasks.length}
              </span>
            )}
          </div>
          {task.subtasks.length > 0 && <Progress value={pct(subDone, task.subtasks.length)} className="mb-2" />}
          <ul className="space-y-1">
            {task.subtasks.map((st) => (
              <li key={st.id} className="group flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-surface-2">
                <input type="checkbox" disabled={!canWork} checked={st.done} onChange={() => s.toggleSubtask(task.id, st.id)} className="h-4 w-4 accent-[var(--accent)]" />
                <span className={cn("flex-1 text-sm", st.done && "text-muted line-through")}>{st.title}</span>
                {canWork && (
                  <button onClick={() => s.deleteSubtask(task.id, st.id)} className="text-muted opacity-0 group-hover:opacity-100" aria-label="Remove subtask">
                    <X size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {canWork && (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newSub.trim()) return;
                void submit(
                  () => s.addSubtask(task.id, newSub.trim()),
                  () => setNewSub(""),
                );
              }}
            >
              <Input value={newSub} onChange={(e) => setNewSub(e.target.value)} placeholder="Add a subtask" />
              <Button type="submit" size="icon" disabled={busy} aria-label="Add subtask">
                <Plus size={16} />
              </Button>
            </form>
          )}
        </section>

        {/* Time */}
        <section className="mt-6">
          <h3 className="mb-2 text-sm font-semibold">Time</h3>
          <div className="flex items-center gap-3 text-sm">
            <span>
              <b>{logged.toFixed(1)}h</b> <span className="text-muted">logged of {task.estimateHours || "—"}h estimate</span>
            </span>
          </div>
          {task.estimateHours > 0 && <Progress value={pct(logged, task.estimateHours)} className="mt-2" color={logged > task.estimateHours ? "#ef4444" : undefined} />}
          {canWork && (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const h = Number(logHours);
                if (!h || h <= 0) return;
                void submit(
                  () => s.addTimeEntry({ taskId: task.id, memberId: s.settings.currentUserId, date: toISODate(new Date()), hours: h, note: "", billable: true }),
                  () => setLogHours(""),
                );
              }}
            >
              <Input type="number" min={0.25} max={24} step={0.25} value={logHours} onChange={(e) => setLogHours(e.target.value)} placeholder="Hours worked today" />
              <Button type="submit" disabled={busy}>
                Log
              </Button>
            </form>
          )}
        </section>

        {/* Comments */}
        <section className="mt-6 pb-6">
          <h3 className="mb-2 text-sm font-semibold">Comments</h3>
          <ul className="space-y-3">
            {task.comments.map((c) => {
              const author = s.members.find((m) => m.id === c.authorId);
              return (
                <li key={c.id} className="flex gap-2.5">
                  <Avatar member={author} size={28} />
                  <div className="min-w-0 flex-1 rounded-lg bg-surface-2 px-3 py-2">
                    <div className="flex items-baseline gap-2 text-xs">
                      <span className="font-medium">{author?.name ?? "Platform or former member"}</span>
                      <span className="text-muted">{formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}</span>
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap text-sm">{c.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          {canWork && (
            <form
              className="mt-3 flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!comment.trim()) return;
                void submit(
                  () => s.addComment(task.id, comment.trim()),
                  () => setComment(""),
                );
              }}
            >
              <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment…" />
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  Comment
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>
      <div className="pb-safe flex items-center gap-2 border-t border-line px-4 py-2 text-xs text-muted">
        <span className={cn("h-2 w-2 rounded-full", statusDot(task.status))} />
        Created {formatDistanceToNow(new Date(task.createdAt), { addSuffix: true })}
      </div>
    </>
  );
}
