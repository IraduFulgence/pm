"use client";

import { eachWeekOfInterval, endOfWeek, format, subWeeks } from "date-fns";
import { Download } from "lucide-react";
import { Avatar, Badge, Button, Card, PageHeader, Progress } from "@/components/ui";
import { PRIORITIES, TASK_STATUSES, cn, daysUntil, fmtMoney, isOverdue, pct, priorityMeta, projectStatusMeta, statusLabel } from "@/lib/utils";
import { taskKeyOf, useStore } from "@/store/useStore";

export default function ReportsPage() {
  const s = useStore();
  const cur = s.settings.currency;

  // Throughput: tasks completed per week over the last 8 weeks
  const now = new Date();
  const weeks = eachWeekOfInterval({ start: subWeeks(now, 7), end: now }, { weekStartsOn: s.settings.weekStartsOn });
  const throughput = weeks.map((w) => {
    const end = endOfWeek(w, { weekStartsOn: s.settings.weekStartsOn });
    return {
      label: format(w, "MMM d"),
      n: s.tasks.filter((t) => t.completedAt && new Date(t.completedAt) >= w && new Date(t.completedAt) <= end).length,
    };
  });
  const maxT = Math.max(1, ...throughput.map((x) => x.n));

  const exportCsv = () => {
    const rows = [
      ["Key", "Title", "Project", "Status", "Priority", "Assignee", "Start", "Due", "Estimate (h)", "Logged (h)", "Labels"],
      ...s.tasks.map((t) => [
        taskKeyOf(t, s.projects),
        t.title,
        s.projects.find((p) => p.id === t.projectId)?.name ?? "",
        statusLabel(t.status),
        priorityMeta(t.priority).label,
        s.members.find((m) => m.id === t.assigneeId)?.name ?? "",
        t.startDate ?? "",
        t.dueDate ?? "",
        String(t.estimateHours),
        s.timeEntries
          .filter((e) => e.taskId === t.id)
          .reduce((a, e) => a + e.hours, 0)
          .toFixed(2),
        t.labels.join(" "),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `tasks-${format(now, "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Health, throughput and effort across the workspace."
        actions={
          <Button onClick={exportCsv}>
            <Download size={16} /> Export tasks (CSV)
          </Button>
        }
      />

      {/* Project health */}
      <Card className="mb-4 overflow-x-auto">
        <div className="border-b border-line p-3 text-sm font-semibold">Project health</div>
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-3 py-2 text-left font-medium">Project</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="w-40 px-3 py-2 text-left font-medium">Progress</th>
              <th className="px-3 py-2 text-right font-medium">Overdue</th>
              <th className="px-3 py-2 text-right font-medium">Est. vs logged</th>
              <th className="px-3 py-2 text-right font-medium">Budget used</th>
              <th className="px-3 py-2 text-left font-medium">Health</th>
            </tr>
          </thead>
          <tbody>
            {s.projects.map((p) => {
              const tasks = s.tasks.filter((t) => t.projectId === p.id);
              const done = tasks.filter((t) => t.status === "done").length;
              const overdue = tasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
              const est = tasks.reduce((a, t) => a + t.estimateHours, 0);
              const logged = s.timeEntries.filter((e) => tasks.some((t) => t.id === e.taskId)).reduce((a, e) => a + e.hours, 0);
              const spent = s.expenses.filter((e) => e.projectId === p.id).reduce((a, e) => a + e.amount, 0);
              const budgetPct = pct(spent, p.budget);
              const progress = pct(done, tasks.length);
              // Rough schedule check: compare progress with elapsed time
              const total = (daysUntil(p.dueDate) ?? 0) - (daysUntil(p.startDate) ?? 0);
              const elapsed = pct(-(daysUntil(p.startDate) ?? 0), total);
              const openRisks = s.risks.filter((r) => r.projectId === p.id && r.status !== "closed" && r.impact === "high").length;
              const score = (overdue > 2 ? 2 : overdue > 0 ? 1 : 0) + (budgetPct > 100 ? 2 : budgetPct > 85 ? 1 : 0) + (elapsed - progress > 25 ? 1 : 0) + (openRisks ? 1 : 0);
              const health =
                p.status === "completed"
                  ? { label: "Closed", cls: "bg-slate-500/15 text-slate-600" }
                  : score >= 3
                    ? { label: "At risk", cls: "bg-rose-500/15 text-rose-600" }
                    : score >= 1
                      ? { label: "Watch", cls: "bg-amber-500/15 text-amber-600" }
                      : { label: "On track", cls: "bg-emerald-500/15 text-emerald-600" };
              const st = projectStatusMeta(p.status);
              return (
                <tr key={p.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
                      {p.name}
                    </span>
                  </td>
                  <td className="px-3">
                    <Badge className={st.cls}>{st.label}</Badge>
                  </td>
                  <td className="px-3">
                    <div className="flex items-center gap-2">
                      <Progress value={progress} color={p.color} />
                      <span className="w-9 text-right text-xs">{progress}%</span>
                    </div>
                  </td>
                  <td className={cn("px-3 text-right", overdue && "font-medium text-rose-600")}>{overdue}</td>
                  <td className="px-3 text-right text-xs">
                    {est}h / <span className={logged > est ? "text-rose-600" : ""}>{logged.toFixed(0)}h</span>
                  </td>
                  <td className={cn("px-3 text-right text-xs", budgetPct > 100 && "text-rose-600")}>
                    {budgetPct}% <span className="text-muted">({fmtMoney(spent, cur)})</span>
                  </td>
                  <td className="px-3">
                    <Badge className={health.cls}>{health.label}</Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-4 text-sm font-semibold">Throughput — tasks completed per week</h3>
          <div className="flex h-40 items-end gap-2">
            {throughput.map((w) => (
              <div key={w.label} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-muted">{w.n || ""}</span>
                <div className="w-full rounded-t bg-emerald-500/80" style={{ height: `${(w.n / maxT) * 110}px`, minHeight: w.n ? 3 : 0 }} />
                <span className="text-[10px] text-muted">{w.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="mb-4 text-sm font-semibold">Open work by priority & status</h3>
          <div className="space-y-3">
            {PRIORITIES.map((pr) => {
              const open = s.tasks.filter((t) => t.priority === pr.id && t.status !== "done");
              return (
                <div key={pr.id}>
                  <div className="mb-1 flex justify-between text-xs">
                    <Badge className={pr.cls}>{pr.label}</Badge>
                    <span className="text-muted">{open.length} open</span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-2">
                    {TASK_STATUSES.filter((x) => x.id !== "done").map((st) => {
                      const n = open.filter((t) => t.status === st.id).length;
                      return n ? <div key={st.id} className={st.dot} style={{ width: `${(n / Math.max(1, open.length)) * 100}%` }} title={`${st.label}: ${n}`} /> : null;
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <h3 className="mb-3 text-sm font-semibold">Team performance</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="py-2 text-left font-medium">Member</th>
                  <th className="py-2 text-right font-medium">Assigned</th>
                  <th className="py-2 text-right font-medium">Completed</th>
                  <th className="py-2 text-right font-medium">Overdue</th>
                  <th className="py-2 text-right font-medium">Hours logged</th>
                  <th className="w-36 py-2 pl-4 text-left font-medium">Completion</th>
                </tr>
              </thead>
              <tbody>
                {s.members.map((m) => {
                  const mine = s.tasks.filter((t) => t.assigneeId === m.id);
                  const done = mine.filter((t) => t.status === "done").length;
                  const od = mine.filter((t) => isOverdue(t.dueDate, t.status)).length;
                  const hrs = s.timeEntries.filter((e) => e.memberId === m.id).reduce((a, e) => a + e.hours, 0);
                  return (
                    <tr key={m.id} className="border-b border-line last:border-0">
                      <td className="py-2">
                        <span className="flex items-center gap-2">
                          <Avatar member={m} size={24} />
                          {m.name}
                        </span>
                      </td>
                      <td className="text-right">{mine.length}</td>
                      <td className="text-right">{done}</td>
                      <td className={cn("text-right", od && "text-rose-600")}>{od}</td>
                      <td className="text-right">{hrs.toFixed(1)}</td>
                      <td className="pl-4">
                        <Progress value={pct(done, mine.length)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
