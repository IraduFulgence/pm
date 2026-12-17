"use client";

import { Download, LogOut, Trash2, Upload } from "lucide-react";
import { useRef } from "react";
import { Avatar, Button, Card, Field, Input, PageHeader, Segmented, Select } from "@/components/ui";
import { roleLabel } from "@/lib/permissions";
import { usageLabel } from "@/lib/plans";
import { CURRENCIES } from "@/lib/utils";
import { useAuth, useOrg, useOrgUsage, usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";

export default function SettingsPage() {
  const s = useStore();
  const { user, isAdmin } = usePermissions();
  const org = useOrg();
  const usage = useOrgUsage();
  const logout = useAuth((a) => a.logout);
  const fileRef = useRef<HTMLInputElement>(null);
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

  const importJson = async (file: File) => {
    try {
      s.importOrg(JSON.parse(await file.text()));
      alert("Workspace imported.");
    } catch (e) {
      alert(`Import failed: ${(e as Error).message}`);
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle={isAdmin && org ? "Workspace preferences and data. Everything is stored in this browser for now." : "Your account and preferences."} />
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

        {isAdmin && org && (
          <Card className="grid gap-4 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h2 className="font-semibold">Organization</h2>
              <p className="text-sm text-muted">
                {usage.plan.label} plan: {usageLabel(usage.members, usage.plan.seats)} members, {usageLabel(usage.projects, usage.plan.projects)} projects
              </p>
            </div>
            <Field label="Organization name">
              <Input value={s.settings.workspaceName} onChange={(e) => set({ workspaceName: e.target.value })} />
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
            <p className="mb-3 text-sm text-muted">Back up or restore this organization as a JSON file. A backend/API can replace browser storage later.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={exportJson}>
                <Download size={16} /> Export JSON
              </Button>
              <Button onClick={() => fileRef.current?.click()}>
                <Upload size={16} /> Import JSON
              </Button>
              <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
              <Button variant="danger" onClick={() => confirm("Delete every project, task and record in this organization? Members stay. This can't be undone.") && s.clearAll()}>
                <Trash2 size={16} /> Start empty
              </Button>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
