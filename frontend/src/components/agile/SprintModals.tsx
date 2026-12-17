"use client";

import { addDays } from "date-fns";
import { useState } from "react";
import { Button, Field, Input, Modal, Select, Textarea, useSubmit } from "@/components/ui";
import { openSprints, sumPoints } from "@/lib/methodology";
import type { Sprint } from "@/lib/types";
import { parseDate, toISODate } from "@/lib/utils";
import { useStore } from "@/store/useStore";

const SPRINT_DAYS = 14;

export function SprintModal({ projectId, sprint, onClose }: { projectId: string; sprint?: Sprint; onClose: () => void }) {
  const s = useStore();
  const { busy, submit } = useSubmit();
  const [f, setF] = useState(() => {
    if (sprint) return { name: sprint.name, goal: sprint.goal, startDate: sprint.startDate, endDate: sprint.endDate };
    // Continue straight after the last sprint, with the next number
    const existing = s.sprints.filter((x) => x.projectId === projectId);
    const today = toISODate(new Date());
    const lastEnd = existing.map((x) => x.endDate).sort().at(-1);
    const start = lastEnd && lastEnd >= today ? addDays(parseDate(lastEnd)!, 1) : new Date();
    return { name: `Sprint ${existing.length + 1}`, goal: "", startDate: toISODate(start), endDate: toISODate(addDays(start, SPRINT_DAYS - 1)) };
  });
  return (
    <Modal open onClose={onClose} title={sprint ? "Edit sprint" : "New sprint"}>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const data = { ...f, name: f.name.trim(), goal: f.goal.trim() };
          void submit(() => (sprint ? s.updateSprint(sprint.id, data) : s.addSprint({ ...data, projectId })), onClose);
        }}
      >
        <Field label="Name" className="col-span-2">
          <Input autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Goal" className="col-span-2">
          <Textarea rows={2} value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} placeholder="What should be true when this sprint ends?" />
        </Field>
        <Field label="Start">
          <Input type="date" required value={f.startDate} max={f.endDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
        </Field>
        <Field label="End">
          <Input type="date" required value={f.endDate} min={f.startDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} />
        </Field>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {sprint ? "Save changes" : "Create sprint"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function CompleteSprintModal({ sprint, onClose }: { sprint: Sprint; onClose: () => void }) {
  const s = useStore();
  const tasks = s.tasks.filter((t) => t.sprintId === sprint.id);
  const done = tasks.filter((t) => t.status === "done");
  const left = tasks.length - done.length;
  const next = openSprints(sprint.projectId, s.sprints).filter((x) => x.id !== sprint.id);
  const { busy, submit } = useSubmit();
  const [moveTo, setMoveTo] = useState(next[0]?.id ?? "");
  return (
    <Modal
      open
      onClose={onClose}
      title={`Complete ${sprint.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => submit(() => s.completeSprint(sprint.id, moveTo || null), onClose)}
          >
            Complete sprint
          </Button>
        </>
      }
    >
      <p className="text-sm">
        {done.length} of {tasks.length} tasks are done, worth {sumPoints(done)} of {sumPoints(tasks)} points.
      </p>
      {left > 0 && (
        <Field label={`Move the ${left} unfinished ${left === 1 ? "task" : "tasks"} to`} className="mt-4">
          <Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
            {next.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
            <option value="">Backlog</option>
          </Select>
        </Field>
      )}
    </Modal>
  );
}
