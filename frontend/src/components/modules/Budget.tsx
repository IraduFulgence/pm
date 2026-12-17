"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Empty, Field, Input, Modal, Progress, Select, Stat, useSubmit } from "@/components/ui";
import type { ExpenseCategory } from "@/lib/types";
import { fmtDate, fmtMoney, pct, toISODate } from "@/lib/utils";
import { useStore } from "@/store/useStore";

const CATEGORIES: ExpenseCategory[] = ["Labor", "Software", "Hardware", "Services", "Travel", "Other"];

/** Budget vs. spend with an expense ledger. Pass `projectId` to scope to one project. */
export function Budget({ projectId }: { projectId?: string }) {
  const s = useStore();
  const cur = s.settings.currency;
  const [adding, setAdding] = useState(false);
  const projects = s.projects.filter((p) => !projectId || p.id === projectId);
  const expenses = s.expenses.filter((e) => !projectId || e.projectId === projectId).sort((a, b) => b.date.localeCompare(a.date));
  const budget = projects.reduce((a, p) => a + p.budget, 0);
  const spent = expenses.reduce((a, e) => a + e.amount, 0);
  const billableHours = s.timeEntries
    .filter((e) => e.billable && (!projectId || s.tasks.find((t) => t.id === e.taskId)?.projectId === projectId))
    .reduce((a, e) => a + e.hours, 0);

  const byCat = CATEGORIES.map((c) => ({ c, v: expenses.filter((e) => e.category === c).reduce((a, e) => a + e.amount, 0) })).filter((x) => x.v > 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total budget" value={fmtMoney(budget, cur)} />
        <Stat label="Spent" value={fmtMoney(spent, cur)} hint={`${pct(spent, budget)}% of budget`} />
        <Stat label="Remaining" value={<span className={budget - spent < 0 ? "text-rose-600" : ""}>{fmtMoney(budget - spent, cur)}</span>} />
        <Stat label="Billable hours" value={billableHours.toFixed(1)} hint="from time tracking" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <h3 className="mb-3 text-sm font-semibold">Budget by project</h3>
          <ul className="space-y-4">
            {projects.map((p) => {
              const sp = s.expenses.filter((e) => e.projectId === p.id).reduce((a, e) => a + e.amount, 0);
              const used = pct(sp, p.budget);
              return (
                <li key={p.id}>
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
                    <span className="font-medium">{p.name}</span>
                    <span className="ml-auto text-xs text-muted">
                      {fmtMoney(sp, cur)} / {fmtMoney(p.budget, cur)}
                    </span>
                  </div>
                  <Progress value={used} color={used > 100 ? "#ef4444" : used > 85 ? "#f59e0b" : p.color} />
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-semibold">Spend by category</h3>
          {byCat.length ? (
            <ul className="space-y-2.5">
              {byCat.map(({ c, v }) => (
                <li key={c} className="text-sm">
                  <div className="mb-1 flex justify-between">
                    <span>{c}</span>
                    <span className="text-muted">{fmtMoney(v, cur)}</span>
                  </div>
                  <Progress value={pct(v, spent)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No expenses yet.</p>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between border-b border-line p-3">
          <h3 className="text-sm font-semibold">Expenses</h3>
          <Button size="sm" variant="primary" onClick={() => setAdding(true)} disabled={!s.projects.length}>
            <Plus size={14} /> Add expense
          </Button>
        </div>
        {expenses.length ? (
          <ul className="divide-y divide-line">
            {expenses.map((e) => {
              const p = s.projects.find((x) => x.id === e.projectId);
              return (
                <li key={e.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{e.title}</p>
                    <p className="text-xs text-muted">
                      {fmtDate(e.date)} {!projectId && p && `· ${p.name}`}
                    </p>
                  </div>
                  <Badge className="hidden bg-surface-2 text-muted sm:inline-flex">{e.category}</Badge>
                  <span className="w-24 text-right font-medium tabular-nums">{fmtMoney(e.amount, cur)}</span>
                  <button onClick={() => s.deleteExpense(e.id)} className="text-muted hover:text-rose-600" aria-label="Delete expense">
                    <Trash2 size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-4">
            <Empty title="No expenses recorded" />
          </div>
        )}
      </Card>
      <ExpenseModal open={adding} onClose={() => setAdding(false)} projectId={projectId} />
    </div>
  );
}

function ExpenseModal({ open, onClose, projectId }: { open: boolean; onClose: () => void; projectId?: string }) {
  const projects = useStore((s) => s.projects);
  const addExpense = useStore((s) => s.addExpense);
  const { busy, submit } = useSubmit();
  const [f, setF] = useState({ title: "", amount: "", category: "Other" as ExpenseCategory, date: toISODate(new Date()), projectId: projectId ?? "" });
  const pid = f.projectId || projectId || projects[0]?.id || "";
  return (
    <Modal open={open} onClose={onClose} title="Add expense">
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!f.title || !Number(f.amount)) return;
          void submit(
            () => addExpense({ title: f.title, amount: Number(f.amount), category: f.category, date: f.date, projectId: pid }),
            () => {
              setF({ ...f, title: "", amount: "" });
              onClose();
            },
          );
        }}
      >
        <Field label="Description" className="col-span-2">
          <Input autoFocus required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Amount">
          <Input type="number" min={0} step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
        </Field>
        <Field label="Date">
          <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="Category">
          <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ExpenseCategory })}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        {!projectId && (
          <Field label="Project">
            <Select value={pid} onChange={(e) => setF({ ...f, projectId: e.target.value })}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Add expense
          </Button>
        </div>
      </form>
    </Modal>
  );
}
