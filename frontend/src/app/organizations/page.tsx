"use client";

import { ArrowRight, KeyRound, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Avatar, Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Progress, Select, Stat, useSubmit } from "@/components/ui";
import { TemporaryPassword, type Login } from "@/components/ui/TemporaryPassword";
import { PLANS, usageLabel } from "@/lib/plans";
import type { Organization, PlanId } from "@/lib/types";
import { CURRENCIES, fmtDate, pct } from "@/lib/utils";
import { useAuth, usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

const planSummary = (id: PlanId) => {
  const p = PLANS.find((x) => x.id === id)!;
  return `${p.seats ?? "Unlimited"} members, ${p.projects ?? "unlimited"} projects`;
};

/** Super admin console: every organization renting a space on the platform. */
export default function OrganizationsPage() {
  const s = useStore();
  const { organizations, superAdmins } = s.platform;
  const openOrganization = useAuth((a) => a.openOrganization);
  const { user } = usePermissions();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Organization | "new" | null>(null);
  const [addingAdmin, setAddingAdmin] = useState(false);

  const [opening, setOpening] = useState(false);
  const [newLogin, setNewLogin] = useState<Login | null>(null);
  const { loadPlatform } = s;

  // Also covers coming here while an organization is open
  useEffect(() => void loadPlatform().catch((e: Error) => useUI.getState().notify(e.message)), [loadPlatform]);

  const total = (key: "members" | "projects") => organizations.reduce((sum, o) => sum + o.usage[key], 0);
  const shown = organizations.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));

  const open = async (o: Organization) => {
    setOpening(true);
    if (await openOrganization(o.id)) router.push("/");
    else setOpening(false);
  };
  const toggleStatus = (o: Organization) => {
    if (o.status === "suspended") s.updateOrganization(o.id, { status: "active" });
    else if (confirm(`Suspend ${o.name}? Its people lose access until you reactivate it. No data is deleted.`)) s.updateOrganization(o.id, { status: "suspended" });
  };

  return (
    <>
      <PageHeader
        title="Organizations"
        subtitle="Every customer with a space on the platform."
        actions={
          <Button variant="primary" onClick={() => setEditing("new")}>
            <Plus size={16} /> New organization
          </Button>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Organizations" value={organizations.length} />
        <Stat label="Suspended" value={organizations.filter((o) => o.status === "suspended").length} />
        <Stat label="Members" value={total("members")} hint="across all organizations" />
        <Stat label="Projects" value={total("projects")} hint="across all organizations" />
      </div>

      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an organization" aria-label="Find an organization" className="mb-4 sm:max-w-xs" />

      {!shown.length && <Empty title={q ? `No organization matches “${q}”` : "No organizations yet"} hint={q ? undefined : "Create one to give a customer their own space."} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((o) => {
          const { admins, limits, usage } = o;
          return (
            <Card key={o.id} className="flex flex-col p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{o.name}</h2>
                  <p className="text-xs text-muted">Since {fmtDate(o.createdAt, "MMM d, yyyy")}</p>
                </div>
                <Badge className="bg-surface-2 text-muted">{limits.label}</Badge>
                <Badge className={o.status === "active" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-rose-500/15 text-rose-600 dark:text-rose-400"}>
                  {o.status === "active" ? "Active" : "Suspended"}
                </Badge>
              </div>
              <dl className="mt-4 space-y-3 text-sm">
                <Usage label="Members" used={usage.members} limit={limits.seats} />
                <Usage label="Projects" used={usage.projects} limit={limits.projects} />
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Admin</dt>
                  <dd className="truncate">{admins.length ? admins.map((a) => a.name).join(", ") : "None"}</dd>
                </div>
              </dl>
              <div className="mt-4 flex items-center gap-1 border-t border-line pt-3">
                <Button size="sm" disabled={opening} onClick={() => open(o)}>
                  Open workspace <ArrowRight size={14} />
                </Button>
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => toggleStatus(o)}>
                  {o.status === "active" ? "Suspend" : "Reactivate"}
                </Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(o)} aria-label={`Edit ${o.name}`}>
                  <Pencil size={14} />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="mt-8">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Super admins</h2>
            <p className="text-xs text-muted">People who run the platform. They can open every organization.</p>
          </div>
          <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={() => setAddingAdmin(true)}>
            <Plus size={14} /> Add super admin
          </Button>
        </div>
        <ul className="divide-y divide-line">
          {superAdmins.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <Avatar member={m} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {m.name} {m.id === user?.id && <span className="text-xs font-normal text-muted">(you)</span>}
                </p>
                <p className="truncate text-xs text-muted">{m.email}</p>
              </div>
              {m.id !== user?.id && (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Send new login details to ${m.name}`}
                  title="Send new login details"
                  onClick={async () => {
                    if (!confirm(`Email ${m.name} new login details? Their current password stops working.`)) return;
                    const sent = await s.resetPassword(m.id);
                    if (sent?.password) setNewLogin({ name: m.name, email: m.email!, password: sent.password, emailed: sent.emailed });
                  }}
                >
                  <KeyRound size={14} />
                </Button>
              )}
              {m.id !== user?.id && (
                <Button size="icon" variant="ghost" aria-label={`Remove ${m.name}`} onClick={() => confirm(`Remove ${m.name} as a super admin?`) && s.deleteMember(m.id)}>
                  <Trash2 size={14} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {editing && <OrganizationModal org={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onAdded={setNewLogin} />}
      {addingAdmin && <SuperAdminModal onClose={() => setAddingAdmin(false)} onAdded={setNewLogin} />}
      {newLogin && <TemporaryPassword {...newLogin} onClose={() => setNewLogin(null)} />}
    </>
  );
}

function Usage({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const over = limit !== null && used > limit;
  return (
    <div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted">{label}</dt>
        <dd className={over ? "font-medium text-rose-600 dark:text-rose-400" : "tabular-nums"}>
          {usageLabel(used, limit)}
          {over && " (over plan)"}
        </dd>
      </div>
      {limit !== null && <Progress value={pct(used, limit)} color={over ? "#e11d48" : undefined} className="mt-1" />}
    </div>
  );
}

function OrganizationModal({ org, onClose, onAdded }: { org?: Organization; onClose: () => void; onAdded: (login: Login) => void }) {
  const { addOrganization, updateOrganization } = useStore();
  const { busy, submit } = useSubmit();
  const [f, setF] = useState({ name: org?.name ?? "", plan: org?.plan ?? ("starter" as PlanId), currency: "EUR", adminName: "", adminEmail: "" });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const name = f.name.trim();
    if (!name) return;
    const admin = { name: f.adminName.trim(), email: f.adminEmail.trim() };
    if (org) void submit(() => updateOrganization(org.id, { name, plan: f.plan }), onClose);
    else
      void submit(
        () => addOrganization({ name, plan: f.plan, currency: f.currency, adminName: admin.name, adminEmail: admin.email }),
        (sent) => {
          onClose();
          onAdded({ ...admin, password: sent.password!, emailed: sent.emailed });
        },
      );
  };

  return (
    <Modal open onClose={onClose} title={org ? "Edit organization" : "New organization"}>
      <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Organization name" className="sm:col-span-2">
          <Input autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Plan" className={org ? "sm:col-span-2" : undefined}>
          <Select value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value as PlanId })}>
            {PLANS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        {!org && (
          <Field label="Currency">
            <Select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
        )}
        <p className="text-xs text-muted sm:col-span-2">{planSummary(f.plan)}</p>
        {!org && (
          <>
            <Field label="First admin's name">
              <Input required value={f.adminName} onChange={(e) => setF({ ...f, adminName: e.target.value })} />
            </Field>
            <Field label="First admin's email">
              <Input type="email" required value={f.adminEmail} onChange={(e) => setF({ ...f, adminEmail: e.target.value })} />
            </Field>
            <p className="text-xs text-muted sm:col-span-2">You get a temporary password to pass on to them. They can then add the rest of the team.</p>
          </>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {org ? "Save changes" : "Create organization"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SuperAdminModal({ onClose, onAdded }: { onClose: () => void; onAdded: (login: Login) => void }) {
  const addMember = useStore((s) => s.addMember);
  const { busy, submit } = useSubmit();
  const [f, setF] = useState({ name: "", email: "" });
  return (
    <Modal open onClose={onClose} title="Add super admin">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const person = { name: f.name.trim(), email: f.email.trim() };
          void submit(
            () => addMember({ ...person, role: "super_admin", title: "Platform", color: "#475569", capacityHours: 40 }),
            (sent) => {
              onClose();
              onAdded({ ...person, password: sent.password!, emailed: sent.emailed });
            },
          );
        }}
      >
        <Field label="Full name">
          <Input autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Email (used to sign in)">
          <Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Add super admin
          </Button>
        </div>
      </form>
    </Modal>
  );
}
