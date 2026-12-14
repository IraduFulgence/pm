"use client";

import { Download, RotateCcw, Trash2, Upload } from "lucide-react";
import { useRef } from "react";
import { Button, Card, Field, Input, PageHeader, Segmented, Select } from "@/components/ui";
import { useStore } from "@/store/useStore";

export default function SettingsPage() {
  const s = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const set = s.updateSettings;

  const exportJson = () => {
    const { members, projects, tasks, milestones, timeEntries, expenses, risks, activities, nextTaskNumber, settings } = useStore.getState();
    const blob = new Blob([JSON.stringify({ members, projects, tasks, milestones, timeEntries, expenses, risks, activities, nextTaskNumber, settings }, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pmk-workspace.json";
    a.click();
  };

  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.tasks) || !Array.isArray(data.projects)) throw new Error("Not a PMK export");
      useStore.setState({ ...data, seeded: true, timer: null });
      alert("Workspace imported.");
    } catch (e) {
      alert(`Import failed: ${(e as Error).message}`);
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Workspace preferences and data. Everything is stored in this browser for now." />
      <div className="grid max-w-3xl gap-4">
        <Card className="grid gap-4 p-4 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">Workspace</h2>
          <Field label="Workspace name">
            <Input value={s.settings.workspaceName} onChange={(e) => set({ workspaceName: e.target.value })} />
          </Field>
          <Field label="Signed in as (demo user switcher)">
            <Select value={s.settings.currentUserId} onChange={(e) => set({ currentUserId: e.target.value })}>
              {s.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} — {m.role}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Currency">
            <Select value={s.settings.currency} onChange={(e) => set({ currency: e.target.value })}>
              {["EUR", "USD", "GBP", "CHF", "RWF", "KES", "NGN", "ZAR"].map((c) => (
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

        <Card className="p-4">
          <h2 className="mb-1 font-semibold">Data</h2>
          <p className="mb-3 text-sm text-muted">Back up or move your workspace as a JSON file. A backend/API can replace browser storage later.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={exportJson}>
              <Download size={16} /> Export JSON
            </Button>
            <Button onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> Import JSON
            </Button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
            <Button onClick={() => confirm("Replace everything with fresh demo data?") && s.resetDemo()}>
              <RotateCcw size={16} /> Reset demo data
            </Button>
            <Button variant="danger" onClick={() => confirm("Delete all projects, tasks and records? This can't be undone.") && s.clearAll()}>
              <Trash2 size={16} /> Start empty
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
