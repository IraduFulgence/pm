"use client";

import { CheckCircle2, Circle, Flag, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, Empty, Field, Input, Modal, Progress, Select, Textarea, useSubmit } from "@/components/ui";
import { cn, daysUntil, fmtDate, pct } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

/** Milestones list with progress from linked tasks. Pass `projectId` to scope to one project. */
export function Milestones({ projectId }: { projectId?: string }) {
  const s = useStore();
  const { canManage } = usePermissions();
  const openNewTask = useUI((u) => u.openNewTask);
  const [adding, setAdding] = useState(false);
  const list = s.milestones.filter((m) => !projectId || m.projectId === projectId).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <div>
      {canManage && (
        <div className="mb-3 flex justify-end">
          <Button variant="primary" onClick={() => setAdding(true)} disabled={!s.projects.length}>
            <Plus size={16} /> New milestone
          </Button>
        </div>
      )}
      {!list.length && <Empty title="No milestones yet" hint="Milestones mark key dates like launches, approvals and handovers." />}
      <ol className="relative space-y-3 border-l-2 border-line pl-5 sm:ml-2">
        {list.map((m) => {
          const project = s.projects.find((p) => p.id === m.projectId);
          const tasks = s.tasks.filter((t) => t.milestoneId === m.id);
          const done = tasks.filter((t) => t.status === "done").length;
          const left = daysUntil(m.dueDate)!;
          return (
            <li key={m.id} className="relative">
              <span
                className={cn(
                  "absolute -left-[31px] top-4 flex h-5 w-5 items-center justify-center rounded-full border-2 bg-surface",
                  m.done ? "border-emerald-500 text-emerald-500" : left < 0 ? "border-rose-500 text-rose-500" : "border-violet-500 text-violet-500",
                )}
              >
                <Flag size={10} />
              </span>
              <div className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start gap-2">
                  <button onClick={() => s.updateMilestone(m.id, { done: !m.done })} disabled={!canManage} aria-label="Toggle milestone complete" className="mt-0.5">
                    {m.done ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} className="text-muted" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <h3 className={cn("font-medium", m.done && "text-muted line-through")}>{m.title}</h3>
                    <p className="text-xs text-muted">
                      {!projectId && project && (
                        <>
                          <span style={{ color: project.color }}>●</span> {project.name} ·{" "}
                        </>
                      )}
                      Due {fmtDate(m.dueDate, "EEE, MMM d yyyy")}
                      {!m.done && <span className={left < 0 ? " text-rose-600" : ""}> · {left < 0 ? `${-left}d overdue` : `in ${left}d`}</span>}
                    </p>
                    {m.description && <p className="mt-1 text-sm text-muted">{m.description}</p>}
                  </div>
                  {canManage && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openNewTask({ projectId: m.projectId, milestoneId: m.id, dueDate: m.dueDate })}>
                        <Plus size={14} /> Task
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Delete milestone" onClick={() => confirm("Delete milestone?") && s.deleteMilestone(m.id)}>
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  )}
                </div>
                {tasks.length > 0 && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs text-muted">
                      <span>
                        {done}/{tasks.length} linked tasks done
                      </span>
                      <span>{pct(done, tasks.length)}%</span>
                    </div>
                    <Progress value={pct(done, tasks.length)} color={project?.color} />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <MilestoneModal open={adding} onClose={() => setAdding(false)} projectId={projectId} />
    </div>
  );
}

function MilestoneModal({ open, onClose, projectId }: { open: boolean; onClose: () => void; projectId?: string }) {
  const projects = useStore((s) => s.projects);
  const addMilestone = useStore((s) => s.addMilestone);
  const { busy, submit } = useSubmit();
  const [f, setF] = useState({ title: "", description: "", dueDate: "", projectId: projectId ?? "" });
  const pid = f.projectId || projectId || projects[0]?.id || "";
  return (
    <Modal open={open} onClose={onClose} title="New milestone">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!f.title || !f.dueDate || !pid) return;
          void submit(
            () => addMilestone({ title: f.title, description: f.description, dueDate: f.dueDate, projectId: pid, done: false }),
            () => {
              setF({ title: "", description: "", dueDate: "", projectId: projectId ?? "" });
              onClose();
            },
          );
        }}
      >
        <Field label="Title">
          <Input autoFocus required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        {!projectId && (
          <Field label="Project">
            <Select value={pid} onChange={(e) => setF({ ...f, projectId: e.target.value })}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Due date">
          <Input type="date" required value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} />
        </Field>
        <Field label="Description">
          <Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Add milestone
          </Button>
        </div>
      </form>
    </Modal>
  );
}
