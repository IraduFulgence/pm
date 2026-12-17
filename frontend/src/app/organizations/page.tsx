"use client";

import { ArrowRight, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Avatar, Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Progress, Select, Stat } from "@/components/ui";
import { DEMO_PASSWORD } from "@/lib/auth";
import { PLANS, planOf, usageLabel } from "@/lib/plans";
import type { Organization, PlanId } from "@/lib/types";
import { CURRENCIES, fmtDate, pct } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { emailTaken, useWorkspace } from "@/store/useStore";

const planSummary = (id: PlanId) => {
  const p = planOf(id);
  return `${p.seats ?? "Unlimited"} members, ${p.projects ?? "unlimited"} projects`;
};

/** Super admin console: every organization renting a space on the platform. */
export default function OrganizationsPage() {
  const s = useWorkspace();
  const { user } = usePermissions();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Organization | "new" | null>(null);
  const [addingAdmin, setAddingAdmin] = useState(false);

  const customers = s.members.filter((m) => m.orgId);
  const superAdmins = s.members.filter((m) => m.role === "super_admin");
  const shown = s.organizations.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));

  const open = (o: Organization) => {
    s.openOrganization(o.id);
    router.push("/");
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
        <Stat label="Organizations" value={s.organizations.length} />
        <Stat label="Suspended" value={s.organizations.filter((o) => o.status === "suspended").length} />
        <Stat label="Members" value={customers.length} hint="across all organizations" />
        <Stat label="Projects" value={s.projects.length} hint="across all organizations" />
      </div>

      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an organization" aria-label="Find an organization" className="mb-4 sm:max-w-xs" />

      {!shown.length && <Empty title={q ? `No organization matches “${q}”` : "No organizations yet"} hint={q ? undefined : "Create one to give a customer their own space."} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((o) => {
          const plan = planOf(o.plan);
          const members = s.members.filter((m) => m.orgId === o.id);
          const projects = s.projects.filter((p) => p.orgId === o.id).length;
          const admins = members.filter((m) => m.role === "admin");
          return (
            <Card key={o.id} className="flex flex-col p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{o.name}</h2>
                  <p className="text-xs text-muted">Since {fmtDate(o.createdAt, "MMM d, yyyy")}</p>
                </div>
                <Badge className="bg-surface-2 text-muted">{plan.label}</Badge>
                <Badge className={o.status === "active" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-rose-500/15 text-rose-600 dark:text-rose-400"}>
                  {o.status === "active" ? "Active" : "Suspended"}
                </Badge>
              </div>
              <dl className="mt-4 space-y-3 text-sm">
                <Usage label="Members" used={members.length} limit={plan.seats} />
                <Usage label="Projects" used={projects} limit={plan.projects} />
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Admin</dt>
                  <dd className="truncate">{admins.length ? admins.map((a) => a.name).join(", ") : "None"}</dd>
                </div>
              </dl>
              <div className="mt-4 flex items-center gap-1 border-t border-line pt-3">
                <Button size="sm" onClick={() => open(o)}>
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
                <Button size="icon" variant="ghost" aria-label={`Remove ${m.name}`} onClick={() => confirm(`Remove ${m.name} as a super admin?`) && s.deleteMember(m.id)}>
                  <Trash2 size={14} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <p>This is a demo platform stored in your browser.</p>
        <Button variant="ghost" size="sm" onClick={() => confirm("Replace every organization with fresh demo data? This can't be undone.") && s.resetDemo()}>
          <RotateCcw size={14} /> Reset demo platform
        </Button>
      </div>

      {editing && <OrganizationModal org={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {addingAdmin && <SuperAdminModal onClose={() => setAddingAdmin(false)} />}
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

function FormError({ children }: { children: string }) {
  return children ? (
    <p role="alert" className="text-sm text-rose-600 dark:text-rose-400 sm:col-span-2">
      {children}
    </p>
  ) : null;
}

function OrganizationModal({ org, onClose }: { org?: Organization; onClose: () => void }) {
  const { addOrganization, updateOrganization } = useWorkspace();
  const [f, setF] = useState({ name: org?.name ?? "", plan: org?.plan ?? ("starter" as PlanId), currency: "EUR", adminName: "", adminEmail: "" });
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = f.name.trim();
    if (!name) return;
    if (org) updateOrganization(org.id, { name, plan: f.plan });
    else {
      if (emailTaken(f.adminEmail)) return setError("This email already has an account on the platform.");
      addOrganization({ name, plan: f.plan, currency: f.currency, adminName: f.adminName.trim(), adminEmail: f.adminEmail.trim() });
    }
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={org ? "Edit organization" : "New organization"}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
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
            <p className="text-xs text-muted sm:col-span-2">They can sign in right away with the demo password, {DEMO_PASSWORD}, and add the rest of the team.</p>
          </>
        )}
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            {org ? "Save changes" : "Create organization"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SuperAdminModal({ onClose }: { onClose: () => void }) {
  const addMember = useWorkspace((s) => s.addMember);
  const [f, setF] = useState({ name: "", email: "" });
  const [error, setError] = useState("");
  return (
    <Modal open onClose={onClose} title="Add super admin">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (emailTaken(f.email)) return setError("This email already has an account on the platform.");
          addMember({ orgId: null, name: f.name.trim(), email: f.email.trim(), role: "super_admin", title: "Platform", color: "#475569", capacityHours: 40 });
          onClose();
        }}
      >
        <Field label="Full name">
          <Input autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Email (used to sign in)">
          <Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Add super admin
          </Button>
        </div>
      </form>
    </Modal>
  );
}
