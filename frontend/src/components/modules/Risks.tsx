"use client";

import { AlertTriangle, Bug, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Card, Empty, Field, Input, Modal, Segmented, Select, Textarea, useSubmit } from "@/components/ui";
import type { Risk, RiskKind, RiskLevel, RiskStatus } from "@/lib/types";
import { cn, riskScore, riskSeverity } from "@/lib/utils";
import { useStore } from "@/store/useStore";

const LEVELS: RiskLevel[] = ["low", "medium", "high"];
const STATUS_META: Record<RiskStatus, string> = {
  open: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  mitigating: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  closed: "bg-slate-500/15 text-slate-600 dark:text-slate-400",
};

/** Risk & issue register with a probability × impact matrix. */
export function Risks({ projectId }: { projectId?: string }) {
  const s = useStore();
  const [kind, setKind] = useState<RiskKind | "all">("all");
  const [editing, setEditing] = useState<Risk | "new" | null>(null);
  const all = s.risks.filter((r) => !projectId || r.projectId === projectId);
  const list = all
    .filter((r) => kind === "all" || r.kind === kind)
    .sort((a, b) => Number(a.status === "closed") - Number(b.status === "closed") || riskScore(b.probability, b.impact) - riskScore(a.probability, a.impact));
  const open = all.filter((r) => r.status !== "closed");

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-semibold">Risk matrix (open)</h3>
          <div className="grid grid-cols-[auto_repeat(3,1fr)] gap-1 text-[11px]">
            <span />
            {LEVELS.map((l) => (
              <span key={l} className="pb-1 text-center capitalize text-muted">
                {l}
              </span>
            ))}
            {[...LEVELS].reverse().map((p) => (
              <div key={p} className="contents">
                <span className="flex items-center pr-1 capitalize text-muted">{p}</span>
                {LEVELS.map((i) => {
                  const n = open.filter((r) => r.probability === p && r.impact === i).length;
                  const score = riskScore(p, i);
                  return (
                    <div
                      key={i}
                      className={cn(
                        "flex aspect-[4/3] items-center justify-center rounded-md text-sm font-semibold",
                        score >= 6 ? "bg-rose-500/20" : score >= 3 ? "bg-amber-500/20" : "bg-emerald-500/20",
                      )}
                    >
                      {n || ""}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="mt-2 text-center text-[11px] text-muted">Impact → · Probability ↑</p>
        </Card>
        <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-3">
          <MiniStat label="Open risks" value={open.filter((r) => r.kind === "risk").length} />
          <MiniStat label="Open issues" value={open.filter((r) => r.kind === "issue").length} />
          <MiniStat label="Critical" value={open.filter((r) => riskScore(r.probability, r.impact) >= 6).length} danger />
          <MiniStat label="Mitigating" value={all.filter((r) => r.status === "mitigating").length} />
          <MiniStat label="Closed" value={all.filter((r) => r.status === "closed").length} />
          <MiniStat label="Total logged" value={all.length} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: "all", label: "All" },
            { value: "risk", label: "Risks" },
            { value: "issue", label: "Issues" },
          ]}
        />
        <Button variant="primary" onClick={() => setEditing("new")} disabled={!s.projects.length}>
          <Plus size={16} /> Log risk / issue
        </Button>
      </div>

      {!list.length ? (
        <Empty title="Nothing logged" hint="Track risks before they happen and issues once they do." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((r) => {
            const sev = riskSeverity(riskScore(r.probability, r.impact));
            const owner = s.members.find((m) => m.id === r.ownerId);
            const project = s.projects.find((p) => p.id === r.projectId);
            return (
              <Card key={r.id} className={cn("p-4", r.status === "closed" && "opacity-60")}>
                <div className="flex items-start gap-2">
                  {r.kind === "issue" ? <Bug size={16} className="mt-0.5 text-rose-500" /> : <AlertTriangle size={16} className="mt-0.5 text-amber-500" />}
                  <div className="min-w-0 flex-1">
                    <h3 className="font-medium leading-snug">{r.title}</h3>
                    {!projectId && project && <p className="text-xs text-muted">{project.name}</p>}
                  </div>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditing(r)} aria-label="Edit">
                    <Pencil size={14} />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => confirm("Delete?") && s.deleteRisk(r.id)} aria-label="Delete">
                    <Trash2 size={14} />
                  </Button>
                </div>
                {r.description && <p className="mt-2 text-sm text-muted">{r.description}</p>}
                {r.mitigation && (
                  <p className="mt-2 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs">
                    <span className="font-medium">Mitigation:</span> {r.mitigation}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge className={sev.cls}>{sev.label}</Badge>
                  <Badge className="bg-surface-2 text-muted">P: {r.probability}</Badge>
                  <Badge className="bg-surface-2 text-muted">I: {r.impact}</Badge>
                  <select
                    value={r.status}
                    onChange={(e) => s.updateRisk(r.id, { status: e.target.value as RiskStatus })}
                    className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-medium outline-none", STATUS_META[r.status])}
                  >
                    <option value="open">Open</option>
                    <option value="mitigating">Mitigating</option>
                    <option value="closed">Closed</option>
                  </select>
                  <span className="ml-auto">
                    <Avatar member={owner} size={22} />
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {editing && <RiskModal risk={editing === "new" ? undefined : editing} projectId={projectId} onClose={() => setEditing(null)} />}
    </div>
  );
}

function MiniStat({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={cn("text-xl font-semibold", danger && value > 0 && "text-rose-600")}>{value}</p>
    </div>
  );
}

function RiskModal({ risk, projectId, onClose }: { risk?: Risk; projectId?: string; onClose: () => void }) {
  const s = useStore();
  const { busy, submit } = useSubmit();
  const [f, setF] = useState({
    kind: risk?.kind ?? ("risk" as RiskKind),
    title: risk?.title ?? "",
    description: risk?.description ?? "",
    probability: risk?.probability ?? ("medium" as RiskLevel),
    impact: risk?.impact ?? ("medium" as RiskLevel),
    status: risk?.status ?? ("open" as RiskStatus),
    ownerId: risk?.ownerId ?? s.members.find((m) => m.id === s.settings.currentUserId)?.id ?? "",
    mitigation: risk?.mitigation ?? "",
    projectId: risk?.projectId ?? projectId ?? s.projects[0]?.id ?? "",
  });
  return (
    <Modal open onClose={onClose} title={risk ? "Edit" : "Log risk or issue"} wide>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!f.title) return;
          const data = { ...f, ownerId: f.ownerId || null };
          void submit(() => (risk ? s.updateRisk(risk.id, data) : s.addRisk(data)), onClose);
        }}
      >
        <Field label="Type">
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as RiskKind })}>
            <option value="risk">Risk (might happen)</option>
            <option value="issue">Issue (happening now)</option>
          </Select>
        </Field>
        <Field label="Project">
          <Select value={f.projectId} onChange={(e) => setF({ ...f, projectId: e.target.value })} disabled={!!projectId}>
            {s.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title" className="col-span-2">
          <Input autoFocus required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Probability">
          <Select value={f.probability} onChange={(e) => setF({ ...f, probability: e.target.value as RiskLevel })}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Impact">
          <Select value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value as RiskLevel })}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Owner">
          <Select value={f.ownerId ?? ""} onChange={(e) => setF({ ...f, ownerId: e.target.value })}>
            <option value="">Unassigned</option>
            {s.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as RiskStatus })}>
            <option value="open">Open</option>
            <option value="mitigating">Mitigating</option>
            <option value="closed">Closed</option>
          </Select>
        </Field>
        <Field label="Description" className="col-span-2">
          <Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Field label="Mitigation / response plan" className="col-span-2">
          <Textarea value={f.mitigation} onChange={(e) => setF({ ...f, mitigation: e.target.value })} />
        </Field>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {risk ? "Save" : "Log it"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
