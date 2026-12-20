"use client";

import { eachWeekOfInterval, endOfWeek, format, subWeeks } from "date-fns";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useState } from "react";
import { Avatar, Badge, Card, Empty, PageHeader, Progress, Segmented, Select, Stat } from "@/components/ui";
import { DownloadMenu } from "@/components/ui/DownloadMenu";
import { PERIODS, buildReport, type Period, type ProjectRow, type StaffRow } from "@/lib/report";
import { toReportFile } from "@/lib/reportFile";
import { PRIORITIES, TASK_STATUSES, cn, fmtMoney, projectStatusMeta } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";

export default function ReportsPage() {
  return (
    <Suspense>
      <Reports />
    </Suspense>
  );
}

const HEALTH: Record<ProjectRow["health"], string> = {
  Closed: "bg-slate-500/15 text-slate-600",
  "On track": "bg-emerald-500/15 text-emerald-600",
  Watch: "bg-amber-500/15 text-amber-600",
  "At risk": "bg-rose-500/15 text-rose-600",
};

function Reports() {
  const s = useStore();
  const router = useRouter();
  const { user, isAdmin } = usePermissions();
  // In the address, so a project page can link to its own report
  const projectId = useSearchParams().get("project");
  const project = s.projects.find((p) => p.id === projectId);
  const [period, setPeriod] = useState<Period>("all");
  const [view, setView] = useState<"project" | "overall">("project");
  const cur = s.settings.currency;

  const report = buildReport(s, project?.id ?? null, period);
  const { totals } = report;
  const tasks = s.tasks.filter((t) => !project || t.projectId === project.id);
  const single = report.projects.length === 1;

  // Throughput: tasks completed per week over the last 8 weeks
  const now = new Date();
  const weeks = eachWeekOfInterval({ start: subWeeks(now, 7), end: now }, { weekStartsOn: s.settings.weekStartsOn });
  const throughput = weeks.map((w) => {
    const end = endOfWeek(w, { weekStartsOn: s.settings.weekStartsOn });
    return {
      label: format(w, "MMM d"),
      n: tasks.filter((t) => t.completedAt && new Date(t.completedAt) >= w && new Date(t.completedAt) <= end).length,
    };
  });
  const maxT = Math.max(1, ...throughput.map((x) => x.n));

  if (!s.projects.length)
    return (
      <>
        <PageHeader title="Reports" />
        <Empty title="Nothing to report yet" hint="Reports appear here once you have a project." />
      </>
    );

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={isAdmin ? "Project health and staff performance across the organization." : "Project health and staff performance on your projects."}
        actions={
          <>
            <Select
              aria-label="Project"
              className="w-48"
              value={project?.id ?? ""}
              onChange={(e) => router.replace(e.target.value ? `/reports?project=${e.target.value}` : "/reports", { scroll: false })}
            >
              <option value="">{isAdmin ? "All projects" : "All my projects"}</option>
              {s.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Select aria-label="Period" className="w-36" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
              {PERIODS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
            <DownloadMenu
              file={() =>
                toReportFile(report, { organization: s.settings.workspaceName, currency: cur, members: s.members, projects: s.projects, project, everyProject: isAdmin, period, by: user?.name ?? "" })
              }
            />
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Tasks completed" value={totals.completed} />
        <Stat label="Finished on time" value={percent(totals.onTime)} hint="Of tasks with a due date" />
        <Stat label="Open now" value={totals.open} />
        <Stat label="Overdue now" value={<span className={cn(totals.overdue > 0 && "text-rose-600")}>{totals.overdue}</span>} />
        <Stat label="Hours logged" value={totals.hours.toFixed(1)} />
      </div>

      <Card className="mb-4">
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">Staff performance</h2>
            <p className="text-xs text-muted">Completed work and hours count within the period. Open and overdue are as of today.</p>
          </div>
          {!single && (
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "project", label: "By project" },
                { value: "overall", label: "Overall" },
              ]}
            />
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium">Person</th>
                {["Assigned", "Completed", "On time", "Open", "Overdue", "Points", "Hours"].map((label) => (
                  <th key={label} className="px-3 py-2 text-right font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view === "overall" && !single
                ? report.staff.map((r) => <StaffTableRow key={r.member?.id ?? ""} row={r} />)
                : report.staffByProject.map(({ project: p, staff }) => (
                    <Fragment key={p.id}>
                      {!single && (
                        <tr className="border-b border-line bg-surface-2">
                          <th colSpan={8} className="px-3 py-2 text-left text-xs font-semibold">
                            <span className="flex items-center gap-2">
                              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
                              {p.name}
                            </span>
                          </th>
                        </tr>
                      )}
                      {staff.map((r) => (
                        <StaffTableRow key={r.member?.id ?? ""} row={r} />
                      ))}
                    </Fragment>
                  ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mb-4 overflow-x-auto">
        <div className="border-b border-line p-3">
          <h2 className="text-sm font-semibold">Project health</h2>
          <p className="text-xs text-muted">As of today, whatever the period.</p>
        </div>
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th className="px-3 py-2 text-left font-medium">Project</th>
              <th className="px-3 py-2 text-left font-medium">Manager</th>
              <th className="px-3 py-2 text-left font-medium">Status</th>
              <th className="w-40 px-3 py-2 text-left font-medium">Progress</th>
              <th className="px-3 py-2 text-right font-medium">Overdue</th>
              <th className="px-3 py-2 text-right font-medium">Est. vs logged</th>
              <th className="px-3 py-2 text-right font-medium">Budget used</th>
              <th className="px-3 py-2 text-left font-medium">Health</th>
            </tr>
          </thead>
          <tbody>
            {report.projects.map(({ project: p, ...r }) => {
              const st = projectStatusMeta(p.status);
              return (
                <tr key={p.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
                      {p.name}
                    </span>
                  </td>
                  <td className="px-3 text-muted">{r.manager?.name}</td>
                  <td className="px-3">
                    <Badge className={st.cls}>{st.label}</Badge>
                  </td>
                  <td className="px-3">
                    <div className="flex items-center gap-2">
                      <Progress value={r.progress} color={p.color} />
                      <span className="w-9 text-right text-xs">{r.progress}%</span>
                    </div>
                  </td>
                  <td className={cn("px-3 text-right", r.overdue && "font-medium text-rose-600")}>{r.overdue}</td>
                  <td className="px-3 text-right text-xs">
                    {r.estimate}h / <span className={r.logged > r.estimate ? "text-rose-600" : ""}>{r.logged.toFixed(0)}h</span>
                  </td>
                  <td className={cn("px-3 text-right text-xs", r.budgetUsed > 100 && "text-rose-600")}>
                    {r.budgetUsed}% <span className="text-muted">({fmtMoney(r.spent, cur)})</span>
                  </td>
                  <td className="px-3">
                    <Badge className={HEALTH[r.health]}>{r.health}</Badge>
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
              const open = tasks.filter((t) => t.priority === pr.id && t.status !== "done");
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
      </div>
    </>
  );
}

const percent = (value: number | null) => (value === null ? "–" : `${value}%`);

function StaffTableRow({ row: r }: { row: StaffRow }) {
  return (
    <tr className="border-b border-line last:border-0">
      <td className="px-3 py-2">
        <span className="flex items-center gap-2">
          <Avatar member={r.member} size={24} />
          {r.member?.name ?? <span className="text-muted">Former members</span>}
        </span>
      </td>
      <td className="px-3 text-right">{r.assigned}</td>
      <td className="px-3 text-right">{r.completed}</td>
      <td className="px-3 text-right">{percent(r.onTime)}</td>
      <td className="px-3 text-right">{r.open}</td>
      <td className={cn("px-3 text-right", r.overdue && "font-medium text-rose-600")}>{r.overdue}</td>
      <td className="px-3 text-right">{r.points}</td>
      <td className="px-3 text-right">{r.hours.toFixed(1)}</td>
    </tr>
  );
}
