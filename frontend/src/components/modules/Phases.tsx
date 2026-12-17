"use client";

import { Check, Lock, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Empty, Field, Input, Modal, Progress, useSubmit } from "@/components/ui";
import { blockingPhase, phasesOf } from "@/lib/methodology";
import type { Phase } from "@/lib/types";
import { cn, daysUntil, fmtDate, pct, statusDot, statusLabel, toISODate } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { taskKeyOf, useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

/** Waterfall phases in order. A phase opens once the one before it is approved. */
export function Phases({ projectId }: { projectId: string }) {
  const s = useStore();
  const { openTask, openNewTask } = useUI();
  const { canManage } = usePermissions();
  const [editing, setEditing] = useState<Phase | "new" | null>(null);
  const phases = phasesOf(projectId, s.phases);
  const loose = s.tasks.filter((t) => t.projectId === projectId && !t.phaseId && t.status !== "done");

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {phases.filter((p) => p.approvedAt).length} of {phases.length} phases approved. Work in a phase starts after the one before it is approved.
        </p>
        {canManage && (
          <Button onClick={() => setEditing("new")}>
            <Plus size={16} /> Add phase
          </Button>
        )}
      </div>
      {!phases.length && <Empty title="No phases yet" hint="Add the stages this project goes through, in order." />}

      <ol className="space-y-3">
        {phases.map((p, i) => {
          const tasks = s.tasks.filter((t) => t.phaseId === p.id).sort((a, b) => a.number - b.number);
          const done = tasks.filter((t) => t.status === "done").length;
          const blocker = p.approvedAt ? undefined : blockingPhase(p, s.phases);
          const open = tasks.length - done;
          const late = !p.approvedAt && (daysUntil(p.dueDate) ?? 0) < 0;
          const approver = s.members.find((m) => m.id === p.approvedById);
          return (
            <li key={p.id} aria-label={p.name} className={cn("rounded-xl border bg-surface", !p.approvedAt && !blocker ? "border-accent/60" : "border-line")}>
              <div className="flex flex-wrap items-start gap-3 p-4">
                <span
                  className={cn(
                    "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    p.approvedAt ? "bg-emerald-600 text-white" : blocker ? "bg-surface-2 text-muted" : "bg-accent text-accent-fg",
                  )}
                >
                  {p.approvedAt ? <Check size={14} /> : blocker ? <Lock size={13} /> : i + 1}
                </span>
                <div className="min-w-0 flex-1 basis-56">
                  <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                    {p.name}
                    <Badge className={p.approvedAt ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : blocker ? "bg-surface-2 text-muted" : "bg-accent/10 text-accent"}>
                      {p.approvedAt ? "Approved" : blocker ? `Waiting for ${blocker.name}` : "In progress"}
                    </Badge>
                  </h3>
                  {p.deliverable && <p className="text-sm">{p.deliverable}</p>}
                  <p className="mt-0.5 text-xs text-muted">
                    {fmtDate(p.startDate)} to {fmtDate(p.dueDate)}
                    {late && <span className="font-medium text-rose-600 dark:text-rose-400">, {-daysUntil(p.dueDate)!} days late</span>}
                    {p.approvedAt && `, approved ${fmtDate(toISODate(new Date(p.approvedAt)))}${approver ? ` by ${approver.name}` : ""}`}
                  </p>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1">
                    {p.approvedAt ? (
                      <Button size="sm" variant="ghost" onClick={() => confirm(`Reopen ${p.name}?`) && s.reopenPhase(p.id)}>
                        <RotateCcw size={14} /> Reopen
                      </Button>
                    ) : (
                      <>
                        {!blocker && (
                          <Button size="sm" variant="primary" disabled={open > 0} title={open > 0 ? `${open} unfinished` : undefined} onClick={() => confirm(`Approve ${p.name}? The next phase can then start.`) && s.approvePhase(p.id)}>
                            <Check size={14} /> Approve
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => openNewTask({ projectId, phaseId: p.id })}>
                          <Plus size={14} /> Task
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                          <Pencil size={14} />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Delete ${p.name}`} onClick={() => confirm(`Delete ${p.name}? Its tasks stay in the project without a phase.`) && s.deletePhase(p.id)}>
                          <Trash2 size={14} />
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
              {tasks.length > 0 && (
                <div className="border-t border-line px-4 py-3">
                  <div className="mb-2 flex items-center gap-3 text-xs text-muted">
                    <span className="shrink-0">
                      {done} of {tasks.length} tasks done
                    </span>
                    <Progress value={pct(done, tasks.length)} />
                  </div>
                  <ul className="-mx-2">
                    {tasks.map((t) => (
                      <li key={t.id}>
                        <button onClick={() => openTask(t.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-2">
                          <span className={cn("h-2 w-2 shrink-0 rounded-full", statusDot(t.status))} />
                          <span className="hidden shrink-0 font-mono text-[11px] text-muted sm:inline">{taskKeyOf(t, s.projects)}</span>
                          <span className={cn("truncate", t.status === "done" && "text-muted line-through")}>{t.title}</span>
                          <span className="ml-auto shrink-0 text-xs text-muted">{statusLabel(t.status)}</span>
                          <Avatar member={s.members.find((m) => m.id === t.assigneeId)} size={20} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {loose.length > 0 && (
        <p className="mt-4 text-sm text-muted">
          {loose.length} open {loose.length === 1 ? "task has" : "tasks have"} no phase. Open a task to place it in one.
        </p>
      )}
      {editing && <PhaseModal projectId={projectId} phase={editing === "new" ? undefined : editing} after={phases.at(-1)?.dueDate} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PhaseModal({ projectId, phase, after, onClose }: { projectId: string; phase?: Phase; after?: string; onClose: () => void }) {
  const { addPhase, updatePhase } = useStore();
  const { busy, submit } = useSubmit();
  const start = after ?? toISODate(new Date());
  const [f, setF] = useState({ name: phase?.name ?? "", deliverable: phase?.deliverable ?? "", startDate: phase?.startDate ?? start, dueDate: phase?.dueDate ?? start });
  return (
    <Modal open onClose={onClose} title={phase ? "Edit phase" : "Add phase"}>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(() => (phase ? updatePhase(phase.id, f) : addPhase({ ...f, projectId })), onClose);
        }}
      >
        <Field label="Name" className="col-span-2">
          <Input autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Pilot" />
        </Field>
        <Field label="What it must deliver to be approved" className="col-span-2">
          <Input value={f.deliverable} onChange={(e) => setF({ ...f, deliverable: e.target.value })} />
        </Field>
        <Field label="Start">
          <Input type="date" required value={f.startDate} max={f.dueDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
        </Field>
        <Field label="End">
          <Input type="date" required value={f.dueDate} min={f.startDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} />
        </Field>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {phase ? "Save changes" : "Add phase"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
