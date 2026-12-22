"use client";

import { Download, LogOut, Trash2 } from "lucide-react";
import { useState } from "react";
import { Avatar, Button, Card, Field, Input, PageHeader, Segmented, Select, useSubmit } from "@/components/ui";
import { api } from "@/lib/api";
import { roleLabel } from "@/lib/permissions";
import { usageLabel } from "@/lib/plans";
import { fmtBytes } from "@/components/tasks/Files";
import { CURRENCIES } from "@/lib/utils";
import { useAuth, useOrg, useOrgUsage, usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";

export default function SettingsPage() {
  const s = useStore();
  const { user, isAdmin } = usePermissions();
  const org = useOrg();
  const usage = useOrgUsage();
  const logout = useAuth((a) => a.logout);
  const set = s.updateSettings;

  const exportJson = () => {
    // `s` holds only this organization's data
    const { members, projects, tasks, milestones, sprints, phases, timeEntries, expenses, risks, activities } = s;
    const { currency, weekStartsOn } = s.settings;
    const data = { members, projects, tasks, milestones, sprints, phases, timeEntries, expenses, risks, activities, settings: { currency, weekStartsOn } };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    a.download = "pmk-organization.json";
    a.click();
  };

  return (
    <>
      <PageHeader title="Settings" subtitle={isAdmin && org ? "Your account, and your organization's preferences and data." : "Your account and preferences."} />
      <div className="grid max-w-3xl gap-4">
        {user && (
          <Card className="flex items-center gap-3 p-4">
            <Avatar member={user} size={40} />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-semibold">{user.name}</h2>
              <p className="truncate text-sm text-muted">
                {roleLabel(user.role)} · {user.email}
              </p>
            </div>
            <Button onClick={logout}>
              <LogOut size={16} /> Sign out
            </Button>
          </Card>
        )}

        <PasswordCard />

        <EmailCard />

        {isAdmin && org && (
          <Card className="grid gap-4 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h2 className="font-semibold">Organization</h2>
              <p className="text-sm text-muted">
                {usage.plan.label} plan: {usageLabel(usage.members, usage.plan.seats)} members, {usageLabel(usage.projects, usage.plan.projects)} projects, {fmtBytes(usage.storage)} of {usage.plan.storageMb === null ? "unlimited" : usage.plan.storageMb >= 1000 ? `${usage.plan.storageMb / 1000} GB` : `${usage.plan.storageMb} MB`} file storage
              </p>
            </div>
            <Field label="Organization name">
              <Input
                  key={s.settings.workspaceName}
                  defaultValue={s.settings.workspaceName}
                  maxLength={100}
                  onBlur={(e) => {
                    const name = e.target.value.trim();
                    if (!name) e.target.value = s.settings.workspaceName;
                    else if (name !== s.settings.workspaceName) set({ workspaceName: name });
                  }}
                />
            </Field>
            <Field label="Currency">
              <Select value={s.settings.currency} onChange={(e) => set({ currency: e.target.value })}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Week starts on">
              <Select value={s.settings.weekStartsOn} onChange={(e) => set({ weekStartsOn: Number(e.target.value) as 0 | 1 })}>
                <option value={1}>Monday</option>
                <option value={0}>Sunday</option>
              </Select>
            </Field>
          </Card>
        )}

        <Card className="p-4">
          <h2 className="mb-3 font-semibold">Appearance</h2>
          <Segmented
            value={s.settings.theme}
            onChange={(v) => set({ theme: v })}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
              { value: "system", label: "System" },
            ]}
          />
        </Card>

        {isAdmin && org && (
          <Card className="p-4">
            <h2 className="mb-1 font-semibold">Data</h2>
            <p className="mb-3 text-sm text-muted">Download this organization&apos;s data as a JSON file, or remove all its projects.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={exportJson}>
                <Download size={16} /> Export JSON
              </Button>
              <Button variant="danger" onClick={() => confirm("Delete every project, task and record in this organization? Members stay. This can't be undone.") && s.clearProjects()}>
                <Trash2 size={16} /> Start empty
              </Button>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

function EmailCard() {
  const { settings, updateSettings } = useStore();
  const { isAdmin, canManage } = usePermissions();
  const org = useOrg();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage("");
    try {
      setMessage(await action());
    } catch (e) {
      setMessage((e as Error).message);
    }
    setBusy(false);
  };
  const sendMine = async () => {
    const { sent, empty } = await api.post<{ sent: boolean; empty: boolean }>("/reminders/me");
    return empty ? "You have nothing open or overdue, so there's nothing to send." : sent ? "Sent. Check your inbox." : "The email couldn't be sent. Ask your administrator to check the email settings.";
  };
  const test = async () => {
    const { to, provider } = await api.post<{ to: string; provider: string }>("/mail/test");
    return `A test email went to ${to} through ${provider}.`;
  };
  if (!org && !isAdmin) return null;
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">Email</h2>
      {org && (
        <label className="flex items-start gap-3">
          <input type="checkbox" checked={settings.emailReminders} onChange={(e) => updateSettings({ emailReminders: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
          <span>
            <span className="block text-sm font-medium">Daily task email</span>
            <span className="block text-sm text-muted">
              Each morning: your overdue tasks, what&apos;s due today and what else is open{canManage ? ", and what's overdue in the projects you manage" : ""}. Nothing is sent on days with nothing to do.
            </span>
          </span>
        </label>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {org && (
          <Button size="sm" disabled={busy} onClick={() => void run(sendMine)}>
            Send me today&apos;s email now
          </Button>
        )}
        {isAdmin && (
          <Button size="sm" disabled={busy} onClick={() => void run(test)}>
            Send a test email
          </Button>
        )}
      </div>
      <p role="status" className={message ? "mt-3 text-sm" : "sr-only"}>
        {message}
      </p>
    </Card>
  );
}

function PasswordCard() {
  const { busy, submit } = useSubmit();
  const [f, setF] = useState({ currentPassword: "", newPassword: "" });
  const [message, setMessage] = useState("");
  const change = async () => {
    try {
      await api.post("/users/me/password", f);
      return true;
    } catch (e) {
      setMessage((e as Error).message);
      return false;
    }
  };
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">Password</h2>
      <form
        className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          setMessage("");
          void submit(change, () => {
            setF({ currentPassword: "", newPassword: "" });
            setMessage("Your password was changed.");
          });
        }}
      >
        <Field label="Current password">
          <Input type="password" autoComplete="current-password" required value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} />
        </Field>
        <Field label="New password (at least 8 characters)">
          <Input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} />
        </Field>
        <Button type="submit" disabled={busy}>
          Change
        </Button>
      </form>
      <p role="status" className={message ? "mt-3 text-sm" : "sr-only"}>
        {message}
      </p>
    </Card>
  );
}
