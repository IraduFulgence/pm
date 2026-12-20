"use client";

import { KeyRound, Mail, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Card, Field, Input, Modal, PageHeader, Progress, Select, useSubmit } from "@/components/ui";
import { canManageMember, canSetPassword, roleLabel, rolesToAdd } from "@/lib/permissions";
import type { Member, Role } from "@/lib/types";
import { TemporaryPassword, type Login } from "@/components/ui/TemporaryPassword";
import { PROJECT_COLORS, cn, daysUntil, pct } from "@/lib/utils";
import { atLimit, usageLabel } from "@/lib/plans";
import { useOrgUsage, usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export default function TeamPage() {
  const s = useStore();
  const { user, isAdmin, canManage } = usePermissions();
  const { plan, members } = useOrgUsage();
  const full = atLimit(members, plan.seats);
  const [newLogin, setNewLogin] = useState<Login | null>(null);
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const [settingPassword, setSettingPassword] = useState<Member | null>(null);

  return (
    <>
      <PageHeader
        title="Team"
        subtitle={isAdmin ? `${usageLabel(members, plan.seats)} members on the ${plan.label} plan.${full ? " Upgrade the plan to add more." : ""}` : `Members, roles and current workload against weekly capacity.${full ? ` All ${plan.seats} seats are taken.` : ""}`}
        actions={
          canManage && (
            <Button variant="primary" disabled={full} onClick={() => setEditing("new")}>
              <Plus size={16} /> {isAdmin ? "Add member" : "Add staff"}
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {s.members.map((m) => {
          const open = s.tasks.filter((t) => t.assigneeId === m.id && t.status !== "done");
          const overdue = open.filter((t) => (daysUntil(t.dueDate) ?? 0) < 0).length;
          const weekHours = s.timeEntries.filter((e) => e.memberId === m.id && (daysUntil(e.date) ?? -99) >= -6).reduce((a, e) => a + e.hours, 0);
          const util = pct(weekHours, m.capacityHours);
          const projects = s.projects.filter((p) => p.memberIds.includes(m.id));
          const manage = canManageMember(user, m);
          const login = canSetPassword(user, m, s.projects) && !!m.email;
          return (
            <Card key={m.id} className="p-4">
              <div className="flex items-start gap-3">
                <Avatar member={m} size={44} />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold">
                    {m.name} {m.id === s.settings.currentUserId && <span className="text-xs font-normal text-muted">(you)</span>}
                  </h3>
                  <p className="truncate text-sm text-muted">{m.title}</p>
                  {m.email && (
                    <a href={`mailto:${m.email}`} className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted hover:text-accent">
                      <Mail size={12} /> {m.email}
                    </a>
                  )}
                </div>
                <Badge className="bg-surface-2 text-muted">{roleLabel(m.role)}</Badge>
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
              {(manage || login) && (
                <div className="mt-4 flex flex-wrap justify-end gap-1">
                  {manage && (
                    <Button size="sm" variant="ghost" onClick={() => setEditing(m)}>
                      <Pencil size={14} /> Edit
                    </Button>
                  )}
                  {login && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Email them a new temporary password"
                        onClick={async () => {
                          if (!confirm(`Email ${m.name} new login details? Their current password stops working.`)) return;
                          const sent = await s.resetPassword(m.id);
                          if (sent?.password) setNewLogin({ name: m.name, email: m.email!, password: sent.password, emailed: sent.emailed });
                        }}
                      >
                        <Send size={14} /> Send login
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setSettingPassword(m)}>
                        <KeyRound size={14} /> Set password
                      </Button>
                    </>
                  )}
                  {manage && m.id !== user?.id && (
                    <Button size="sm" variant="ghost" onClick={() => confirm(`Remove ${m.name}? Their tasks become unassigned.`) && s.deleteMember(m.id)}>
                      <Trash2 size={14} /> Remove
                    </Button>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
      {editing && <MemberModal member={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onAdded={setNewLogin} />}
      {newLogin && <TemporaryPassword {...newLogin} onClose={() => setNewLogin(null)} />}
      {settingPassword && <SetPasswordModal member={settingPassword} onClose={() => setSettingPassword(null)} />}
    </>
  );
}

/** A manager chooses someone's password, for example when they are locked out. */
function SetPasswordModal({ member, onClose }: { member: Member; onClose: () => void }) {
  const resetPassword = useStore((s) => s.resetPassword);
  const notify = useUI((s) => s.notify);
  const { busy, submit } = useSubmit();
  const [password, setPassword] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  return (
    <Modal open onClose={onClose} title={`Set a password for ${member.name}`}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(
            () => resetPassword(member.id, { password, sendEmail }),
            (sent) => {
              onClose();
              notify(
                sent.emailed === null
                  ? `${member.name}'s password was changed. Let them know the new one.`
                  : sent.emailed
                    ? `${member.name}'s password was changed and emailed to ${member.email}.`
                    : `${member.name}'s password was changed, but the email couldn't be sent. Let them know the new one.`,
              );
            },
          );
        }}
      >
        <p className="text-sm text-muted">Their current password stops working and they are signed out everywhere.</p>
        <Field label="New password (at least 8 characters)">
          <Input autoFocus type="text" autoComplete="off" spellCheck={false} required minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} className="font-mono" />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
          Email the new password to {member.email}
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Set password
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function MemberModal({ member, onClose, onAdded }: { member?: Member; onClose: () => void; onAdded: (login: Login) => void }) {
  const { projects, addMember, updateMember } = useStore();
  const { user, isAdmin } = usePermissions();
  // With one project there is nothing to choose, so it starts picked
  const [projectIds, setProjectIds] = useState(() => (!isAdmin && projects.length === 1 ? [projects[0]!.id] : []));
  const { busy, submit } = useSubmit();
  const [sendEmail, setSendEmail] = useState(true);
  const [f, setF] = useState(() => ({
    name: member?.name ?? "",
    email: member?.email ?? "",
    title: member?.title ?? "",
    role: member?.role ?? ("staff" as Role),
    capacityHours: String(member?.capacityHours ?? 40),
    color: member?.color ?? PROJECT_COLORS[Math.floor(Math.random() * PROJECT_COLORS.length)]!,
  }));
  return (
    <Modal open onClose={onClose} title={member ? "Edit member" : isAdmin ? "Add member" : "Add staff"}>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const email = f.email.trim();
          if (!f.name || !email) return;
          const data = { ...f, email, capacityHours: Number(f.capacityHours) || 40 };
          if (member) void submit(() => updateMember(member.id, data), onClose);
          else
            void submit(
              () => addMember({ ...data, projectIds, sendEmail }),
              (sent) => {
                onClose();
                onAdded({ name: data.name, email, password: sent.password!, emailed: sent.emailed });
              },
            );
        }}
      >
        <Field label="Full name" className="col-span-2">
          <Input autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Email (used to sign in)" className="col-span-2">
          <Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Job title">
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Role">
          <Select disabled={member?.id === user?.id || !isAdmin} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {rolesToAdd(user).map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Weekly capacity (hours)">
          <Input type="number" min={0} value={f.capacityHours} onChange={(e) => setF({ ...f, capacityHours: e.target.value })} />
        </Field>
        <Field label="Color">
          <Input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} className="p-1" />
        </Field>
        {!member && projects.length > 0 && (
          <fieldset className="col-span-2">
            <legend className="text-xs font-medium text-muted">Add to projects</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {projects.map((p) => {
                const on = projectIds.includes(p.id);
                return (
                  <button
                    type="button"
                    key={p.id}
                    aria-pressed={on}
                    onClick={() => setProjectIds(on ? projectIds.filter((id) => id !== p.id) : [...projectIds, p.id])}
                    className={cn("rounded-full border px-3 py-1 text-xs", on ? "border-accent bg-accent/10 font-medium" : "border-line text-muted")}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        {!member && (
          <label className="col-span-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Email them their login details
          </label>
        )}
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {member ? "Save" : isAdmin ? "Add member" : "Add staff"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
