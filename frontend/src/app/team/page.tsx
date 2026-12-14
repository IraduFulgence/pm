"use client";

import { Mail, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Card, Field, Input, Modal, PageHeader, Progress, Select } from "@/components/ui";
import type { Member, Role } from "@/lib/types";
import { PROJECT_COLORS, daysUntil, pct } from "@/lib/utils";
import { useStore } from "@/store/useStore";

const ROLES: Role[] = ["Admin", "Project Manager", "Member", "Viewer"];

export default function TeamPage() {
  const s = useStore();
  const [editing, setEditing] = useState<Member | "new" | null>(null);

  return (
    <>
      <PageHeader
        title="Team"
        subtitle="Members, roles and current workload against weekly capacity."
        actions={
          <Button variant="primary" onClick={() => setEditing("new")}>
            <Plus size={16} /> Add member
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {s.members.map((m) => {
          const open = s.tasks.filter((t) => t.assigneeId === m.id && t.status !== "done");
          const overdue = open.filter((t) => (daysUntil(t.dueDate) ?? 0) < 0).length;
          const weekHours = s.timeEntries.filter((e) => e.memberId === m.id && (daysUntil(e.date) ?? -99) >= -6).reduce((a, e) => a + e.hours, 0);
          const util = pct(weekHours, m.capacityHours);
          const projects = s.projects.filter((p) => p.memberIds.includes(m.id));
          return (
            <Card key={m.id} className="p-4">
              <div className="flex items-start gap-3">
                <Avatar member={m} size={44} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold">
                    {m.name} {m.id === s.settings.currentUserId && <span className="text-xs font-normal text-muted">(you)</span>}
                  </h3>
                  <p className="truncate text-sm text-muted">{m.title}</p>
                  <a href={`mailto:${m.email}`} className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted hover:text-accent">
                    <Mail size={12} /> {m.email}
                  </a>
                </div>
                <Badge className="bg-surface-2 text-muted">{m.role}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-surface-2 py-2">
                  <p className="text-lg font-semibold">{open.length}</p>
                  <p className="text-[11px] text-muted">open tasks</p>
                </div>
                <div className="rounded-lg bg-surface-2 py-2">
                  <p className={`text-lg font-semibold ${overdue ? "text-rose-600" : ""}`}>{overdue}</p>
                  <p className="text-[11px] text-muted">overdue</p>
                </div>
                <div className="rounded-lg bg-surface-2 py-2">
                  <p className="text-lg font-semibold">{projects.length}</p>
                  <p className="text-[11px] text-muted">projects</p>
                </div>
              </div>
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-muted">
                  <span>Logged last 7 days</span>
                  <span>
                    {weekHours.toFixed(1)}h / {m.capacityHours}h
                  </span>
                </div>
                <Progress value={util} color={util > 100 ? "#ef4444" : util > 85 ? "#f59e0b" : "#10b981"} />
              </div>
              <div className="mt-4 flex justify-end gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing(m)}>
                  <Pencil size={14} /> Edit
                </Button>
                {m.id !== s.settings.currentUserId && (
                  <Button size="sm" variant="ghost" onClick={() => confirm(`Remove ${m.name}? Their tasks become unassigned.`) && s.deleteMember(m.id)}>
                    <Trash2 size={14} /> Remove
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {editing && <MemberModal member={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function MemberModal({ member, onClose }: { member?: Member; onClose: () => void }) {
  const { addMember, updateMember } = useStore();
  const [f, setF] = useState(() => ({
    name: member?.name ?? "",
    email: member?.email ?? "",
    title: member?.title ?? "",
    role: member?.role ?? ("Member" as Role),
    capacityHours: String(member?.capacityHours ?? 40),
    color: member?.color ?? PROJECT_COLORS[Math.floor(Math.random() * PROJECT_COLORS.length)]!,
  }));
  return (
    <Modal open onClose={onClose} title={member ? "Edit member" : "Add member"}>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!f.name) return;
          const data = { ...f, capacityHours: Number(f.capacityHours) || 40 };
          if (member) updateMember(member.id, data);
          else addMember(data);
          onClose();
        }}
      >
        <Field label="Full name" className="col-span-2">
          <Input autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Email" className="col-span-2">
          <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Job title">
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Role">
          <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <Field label="Weekly capacity (hours)">
          <Input type="number" min={0} value={f.capacityHours} onChange={(e) => setF({ ...f, capacityHours: e.target.value })} />
        </Field>
        <Field label="Color">
          <Input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} className="p-1" />
        </Field>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            {member ? "Save" : "Add member"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
