"use client";

import { useState } from "react";
import { Button, Field, Input, Modal, Select, Textarea, useSubmit } from "@/components/ui";
import type { Priority, TaskStatus, TaskType } from "@/lib/types";
import { POINTS, TASK_TYPES, methodologyOf, openSprints, phasesOf } from "@/lib/methodology";
import { isOnProject } from "@/lib/permissions";
import { PRIORITIES, TASK_STATUSES } from "@/lib/utils";
import { useStore } from "@/store/useStore";
import { useUI, type NewTaskDefaults } from "@/store/useUI";

export function TaskFormModal() {
  const { newTask, closeNewTask } = useUI();
  return (
    <Modal open={!!newTask} onClose={closeNewTask} title="New task" wide>
      {newTask && <TaskForm defaults={newTask} onDone={closeNewTask} />}
    </Modal>
  );
}

function TaskForm({ defaults, onDone }: { defaults: NewTaskDefaults; onDone: () => void }) {
  const projects = useStore((s) => s.projects);
  const allMembers = useStore((s) => s.members);
  const milestonesAll = useStore((s) => s.milestones);
  const sprints = useStore((s) => s.sprints);
  const phases = useStore((s) => s.phases);
  const addTask = useStore((s) => s.addTask);
  const openTask = useUI((s) => s.openTask);
  const filter = useUI((s) => s.projectFilter);

  const [form, setForm] = useState({
    title: "",
    description: "",
    projectId: defaults.projectId ?? (filter !== "all" ? filter : projects.find((p) => p.status === "active")?.id ?? projects[0]?.id ?? ""),
    status: defaults.status ?? ("todo" as TaskStatus),
    priority: "medium" as Priority,
    assigneeId: "",
    startDate: "",
    dueDate: defaults.dueDate ?? "",
    estimateHours: "",
    labels: "",
    milestoneId: defaults.milestoneId ?? "",
    type: "task" as TaskType,
    storyPoints: "",
    sprintId: defaults.sprintId ?? "",
    phaseId: defaults.phaseId ?? "",
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const milestones = milestonesAll.filter((m) => m.projectId === form.projectId);

  // Only the project team can be assigned, since other staff can't see the project
  const project = projects.find((p) => p.id === form.projectId);
  const methodology = methodologyOf(project);
  const members = allMembers.filter((m) => project && isOnProject(m.id, project));

  const { busy, submit } = useSubmit();
  const create = (openAfter: boolean) => {
    if (!form.title.trim() || !form.projectId) return;
    const task = {
      title: form.title.trim(),
      description: form.description,
      projectId: form.projectId,
      status: form.status,
      priority: form.priority,
      assigneeId: form.assigneeId || null,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      estimateHours: Number(form.estimateHours) || 0,
      labels: form.labels
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean),
      milestoneId: form.milestoneId || null,
      type: form.type,
      storyPoints: Number(form.storyPoints) || null,
      sprintId: form.sprintId || null,
      phaseId: form.phaseId || null,
    };
    void submit(
      () => addTask(task),
      (id) => {
        onDone();
        if (openAfter) openTask(id);
      },
    );
  };

  if (!projects.length) return <p className="text-sm text-muted">Create a project first, then add tasks to it.</p>;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        create(false);
      }}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      <Field label="Title" className="sm:col-span-2">
        <Input autoFocus required value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="What needs to be done?" />
      </Field>
      <Field label="Project">
        <Select value={form.projectId} onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value, milestoneId: "", assigneeId: "", sprintId: "", phaseId: "" }))}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Type">
        <Select value={form.type} onChange={(e) => set("type", e.target.value as TaskType)}>
          {TASK_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Assignee">
        <Select value={form.assigneeId} onChange={(e) => set("assigneeId", e.target.value)}>
          <option value="">Unassigned</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Status">
        <Select value={form.status} onChange={(e) => set("status", e.target.value as TaskStatus)}>
          {TASK_STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Priority">
        <Select value={form.priority} onChange={(e) => set("priority", e.target.value as Priority)}>
          {PRIORITIES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      {methodology.sprints && (
        <>
          <Field label="Story points">
            <Select value={form.storyPoints} onChange={(e) => set("storyPoints", e.target.value)}>
              <option value="">Not estimated</option>
              {POINTS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </Field>
          <Field label="Sprint">
            <Select value={form.sprintId} onChange={(e) => set("sprintId", e.target.value)}>
              <option value="">Backlog</option>
              {openSprints(form.projectId, sprints).map((x) => (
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
          <Select value={form.phaseId} onChange={(e) => set("phaseId", e.target.value)}>
            <option value="">None</option>
            {phasesOf(form.projectId, phases)
              .filter((p) => !p.approvedAt)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </Select>
        </Field>
      )}
      <Field label="Start date">
        <Input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
      </Field>
      <Field label="Due date">
        <Input type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
      </Field>
      <Field label="Estimate (hours)">
        <Input type="number" min={0} step={0.5} value={form.estimateHours} onChange={(e) => set("estimateHours", e.target.value)} />
      </Field>
      <Field label="Milestone">
        <Select value={form.milestoneId} onChange={(e) => set("milestoneId", e.target.value)}>
          <option value="">None</option>
          {milestones.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Labels (comma separated)" className="sm:col-span-2">
        <Input value={form.labels} onChange={(e) => set("labels", e.target.value)} placeholder="frontend, bug" />
      </Field>
      <Field label="Description" className="sm:col-span-2">
        <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="button" disabled={busy} onClick={() => create(true)}>
          Create & open
        </Button>
        <Button type="submit" variant="primary" disabled={busy}>
          Create task
        </Button>
      </div>
    </form>
  );
}
