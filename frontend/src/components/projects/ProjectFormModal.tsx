"use client";

import { addDays } from "date-fns";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, Input, Modal, Select, Textarea, useSubmit } from "@/components/ui";
import { METHODOLOGIES, WIP_STATUSES, methodologyOf } from "@/lib/methodology";
import type { Methodology, Project, ProjectStatus, TaskStatus } from "@/lib/types";
import { isManager } from "@/lib/permissions";
import { PROJECT_COLORS, PROJECT_STATUSES, cn, statusLabel, toISODate } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export function ProjectFormModal() {
  const { projectModal, closeProjectModal } = useUI();
  const editing = useStore((s) => (projectModal && projectModal.id ? s.projects.find((p) => p.id === projectModal.id) : undefined));
  return (
    <Modal open={!!projectModal} onClose={closeProjectModal} title={editing ? "Edit project" : "New project"} wide>
      {projectModal && <ProjectForm key={editing?.id ?? "new"} project={editing} onDone={closeProjectModal} />}
    </Modal>
  );
}

function ProjectForm({ project, onDone }: { project?: Project; onDone: () => void }) {
  const members = useStore((s) => s.members);
  const me = useStore((s) => s.settings.currentUserId);
  const { addProject, updateProject } = useStore();
  const { isAdmin } = usePermissions();
  // A project manager runs what they create; only admins choose someone else
  const managers = members.filter((m) => m.id === project?.ownerId || (isAdmin ? isManager(m) : !project && m.id === me));
  const router = useRouter();

  const [form, setForm] = useState(() => ({
    name: project?.name ?? "",
    key: project?.key ?? "",
    description: project?.description ?? "",
    color: project?.color ?? PROJECT_COLORS[Math.floor(Math.random() * PROJECT_COLORS.length)]!,
    status: project?.status ?? ("planning" as ProjectStatus),
    startDate: project?.startDate ?? toISODate(new Date()),
    dueDate: project?.dueDate ?? toISODate(addDays(new Date(), 30)),
    ownerId: project?.ownerId ?? managers.find((m) => m.id === me)?.id ?? managers[0]?.id ?? "",
    memberIds: project?.memberIds ?? [],
    methodology: project?.methodology ?? ("scrum" as Methodology),
    wipLimits: project?.wipLimits ?? {},
    budget: String(project?.budget ?? ""),
  }));
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const setLimit = (id: TaskStatus, limit: number) => {
    const rest = Object.fromEntries(Object.entries(form.wipLimits).filter(([k]) => k !== id));
    set("wipLimits", limit > 0 ? { ...rest, [id]: limit } : rest);
  };

  const autoKey = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 4) || "PRJ";

  const { busy, submit } = useSubmit();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const data = {
      ...form,
      name: form.name.trim(),
      key: (form.key || autoKey(form.name)).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6),
      budget: Number(form.budget) || 0,
      memberIds: Array.from(new Set([form.ownerId, ...form.memberIds])),
    };
    if (project) void submit(() => updateProject(project.id, data), onDone);
    else
      void submit(
        () => addProject(data),
        (id) => {
          router.push(`/projects/${id}`);
          onDone();
        },
      );
  };

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Project name" className="sm:col-span-2">
        <Input autoFocus required value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Customer Portal" />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="mb-1.5 text-xs font-medium text-muted">How the team works</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {METHODOLOGIES.map((m) => (
            <label
              key={m.id}
              className={cn(
                "cursor-pointer rounded-lg border px-3 py-2 has-focus-visible:ring-2 has-focus-visible:ring-accent/40",
                form.methodology === m.id ? "border-accent bg-accent/10" : "border-line hover:bg-surface-2",
              )}
            >
              <input type="radio" name="methodology" value={m.id} checked={form.methodology === m.id} onChange={() => set("methodology", m.id)} className="sr-only" />
              <span className="block text-sm font-medium">{m.label}</span>
              <span className="block text-xs text-muted">{m.summary}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {methodologyOf(form).wip && (
        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          {WIP_STATUSES.map((id) => (
            <Field key={id} label={`${statusLabel(id)} limit`}>
              <Input type="number" min={1} value={form.wipLimits[id] ?? ""} onChange={(e) => setLimit(id, Number(e.target.value))} placeholder="None" />
            </Field>
          ))}
        </div>
      )}
      <Field label="Key (used in task IDs)">
        <Input value={form.key} onChange={(e) => set("key", e.target.value.toUpperCase())} placeholder={autoKey(form.name)} maxLength={6} />
      </Field>
      <Field label="Status">
        <Select value={form.status} onChange={(e) => set("status", e.target.value as ProjectStatus)}>
          {PROJECT_STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Start date">
        <Input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
      </Field>
      <Field label="Due date">
        <Input type="date" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
      </Field>
      <Field label="Project manager">
        <Select disabled={!isAdmin} value={form.ownerId} onChange={(e) => set("ownerId", e.target.value)}>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Budget">
        <Input type="number" min={0} value={form.budget} onChange={(e) => set("budget", e.target.value)} placeholder="0" />
      </Field>
      <div className="sm:col-span-2">
        <span className="text-xs font-medium text-muted">Color</span>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {PROJECT_COLORS.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => set("color", c)}
              aria-label={`Color ${c}`}
              className={cn("h-7 w-7 rounded-full ring-offset-2 ring-offset-surface", form.color === c && "ring-2 ring-fg")}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <div className="sm:col-span-2">
        <span className="text-xs font-medium text-muted">Team</span>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {members.map((m) => {
            const on = form.memberIds.includes(m.id);
            return (
              <button
                type="button"
                key={m.id}
                onClick={() => set("memberIds", on ? form.memberIds.filter((x) => x !== m.id) : [...form.memberIds, m.id])}
                className={cn("rounded-full border px-3 py-1 text-xs", on ? "border-accent bg-accent/10 font-medium" : "border-line text-muted")}
              >
                {m.name}
              </button>
            );
          })}
        </div>
      </div>
      <Field label="Description" className="sm:col-span-2">
        <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {project ? "Save changes" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
