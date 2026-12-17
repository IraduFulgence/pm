"use client";

import { differenceInCalendarDays, endOfWeek, startOfWeek, subWeeks } from "date-fns";
import { useState, type ReactNode } from "react";
import { Card, Empty, Stat } from "@/components/ui";
import { burndown, methodologyOf, velocity } from "@/lib/methodology";
import type { Project } from "@/lib/types";
import { fmtDate, toISODate } from "@/lib/utils";
import { useStore } from "@/store/useStore";

const W = 600;
const H = 220;
const PAD = { left: 34, right: 12, top: 12, bottom: 26 };
const plotW = W - PAD.left - PAD.right;
const plotH = H - PAD.top - PAD.bottom;

/** Delivery charts: burndown and velocity for sprints, flow metrics for Kanban. */
export function Insights({ project }: { project: Project }) {
  return methodologyOf(project).sprints ? <SprintInsights projectId={project.id} /> : <FlowInsights project={project} />;
}

function SprintInsights({ projectId }: { projectId: string }) {
  const s = useStore();
  const active = s.sprints.find((x) => x.projectId === projectId && x.status === "active");
  const done = s.sprints
    .filter((x) => x.projectId === projectId && x.status === "completed")
    .sort((a, b) => a.endDate.localeCompare(b.endDate))
    .slice(-8);
  const speed = velocity(projectId, s.sprints);
  const chart = active ? burndown(active, s.tasks.filter((t) => t.sprintId === active.id)) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-4">
        <h3 className="text-sm font-semibold">Burndown{active && `: ${active.name}`}</h3>
        {chart && chart.total > 0 ? (
          <>
            <p className="mb-3 text-xs text-muted">Work left at the end of each day, in {chart.unit}</p>
            <Burndown {...chart} />
            <DataTable head={["Day", `${chart.unit} left`, "Even pace"]} rows={chart.days.map((d) => [fmtDate(d.date), d.left ?? "–", d.ideal.toFixed(1)])} />
          </>
        ) : (
          <div className="mt-3">
            <Empty title="No sprint is running" hint="The burndown starts with the sprint." />
          </div>
        )}
      </Card>
      <Card className="p-4">
        <h3 className="text-sm font-semibold">Velocity</h3>
        {done.length ? (
          <>
            <p className="mb-3 text-xs text-muted">Points per completed sprint{speed !== null && `, ${Math.round(speed)} on average lately`}</p>
            <Bars
              series={[
                { name: "Planned", color: "var(--muted)" },
                { name: "Finished", color: "var(--accent)" },
              ]}
              groups={done.map((x) => ({ label: x.name, values: [x.committedPoints, x.completedPoints] }))}
            />
            <DataTable head={["Sprint", "Planned", "Finished"]} rows={done.map((x) => [x.name, x.committedPoints, x.completedPoints])} />
          </>
        ) : (
          <div className="mt-3">
            <Empty title="No completed sprints yet" hint="Velocity appears after the first one." />
          </div>
        )}
      </Card>
    </div>
  );
}

function FlowInsights({ project }: { project: Project }) {
  const s = useStore();
  const tasks = s.tasks.filter((t) => t.projectId === project.id);
  const finished = tasks.filter((t) => t.completedAt);
  const lead = finished.map((t) => Math.max(0, differenceInCalendarDays(new Date(t.completedAt!), new Date(t.createdAt)))).sort((a, b) => a - b);
  const mid = lead.length / 2;
  const median = lead.length ? (lead[Math.floor(mid)]! + lead[Math.ceil(mid) - 1]!) / 2 : null;
  const { weekStartsOn } = s.settings;
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const day = subWeeks(new Date(), 7 - i);
    const from = startOfWeek(day, { weekStartsOn });
    const to = endOfWeek(day, { weekStartsOn });
    return { label: fmtDate(toISODate(from)), values: [finished.filter((t) => new Date(t.completedAt!) >= from && new Date(t.completedAt!) <= to).length] };
  });
  const recent = weeks.slice(-4).reduce((a, w) => a + w.values[0]!, 0) / 4;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="In progress now" value={tasks.filter((t) => t.status === "in_progress" || t.status === "review").length} hint="including in review" />
        <Stat label="Typical lead time" value={median === null ? "–" : `${median} days`} hint="median, from created to done" />
        <Stat label="Throughput" value={recent.toFixed(1)} hint="tasks per week, last 4 weeks" />
      </div>
      <Card className="p-4">
        <h3 className="text-sm font-semibold">Tasks finished per week</h3>
        <p className="mb-3 text-xs text-muted">Last 8 weeks, by the week&apos;s first day</p>
        <div className="max-w-2xl">
          <Bars series={[{ name: "Finished", color: "var(--accent)" }]} groups={weeks} />
        </div>
        <DataTable head={["Week of", "Finished"]} rows={weeks.map((w) => [w.label, w.values[0]!])} />
      </Card>
    </div>
  );
}

/* ---------------- Charts ---------------- */
/** A round axis maximum and its gridlines. */
function scale(max: number) {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((x) => max / x <= 4) ?? Math.ceil(max / 4);
  const top = Math.max(step, Math.ceil(max / step) * step);
  return { y: (v: number) => PAD.top + plotH * (1 - v / top), ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

function Grid({ ticks, y }: ReturnType<typeof scale>) {
  return ticks.map((t) => (
    <g key={t}>
      <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" />
      <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">
        {t}
      </text>
    </g>
  ));
}

function Tip({ x, children }: { x: number; children: ReactNode }) {
  const right = x > W / 2;
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg"
      style={right ? { right: `${100 - (x / W) * 100 + 2}%` } : { left: `${(x / W) * 100 + 2}%` }}
    >
      {children}
    </div>
  );
}

function Legend({ items }: { items: { name: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="mb-2 flex gap-4 text-xs text-muted">
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-1.5">
          {i.dashed ? <span className="w-4 border-t-2 border-dashed" style={{ borderColor: i.color }} /> : <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />}
          {i.name}
        </li>
      ))}
    </ul>
  );
}

function Burndown({ days, total, unit }: ReturnType<typeof burndown>) {
  const [hover, setHover] = useState<number | null>(null);
  const axis = scale(total);
  const x = (i: number) => PAD.left + (days.length > 1 ? (plotW * i) / (days.length - 1) : 0);
  const known = days.flatMap((d, i) => (d.left === null ? [] : [{ i, left: d.left }]));
  const last = known.at(-1);
  const every = Math.max(1, Math.ceil(days.length / 6));
  const d = hover === null ? undefined : days[hover];
  return (
    <div className="relative">
      <Legend
        items={[
          { name: "Work left", color: "var(--accent)" },
          { name: "Even pace", color: "var(--muted)", dashed: true },
        ]}
      />
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Burndown: ${last?.left ?? total} of ${total} ${unit} left`}
          className="w-full"
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - box.left) / box.width) * W;
            setHover(Math.min(days.length - 1, Math.max(0, Math.round(((px - PAD.left) / plotW) * (days.length - 1)))));
          }}
        >
          <Grid {...axis} />
          {days.map((day, i) =>
            i % every === 0 ? (
              <text key={day.date} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : "middle"} className="fill-muted text-[11px]">
                {fmtDate(day.date)}
              </text>
            ) : null,
          )}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--muted)" />}
          <line x1={x(0)} y1={axis.y(total)} x2={x(days.length - 1)} y2={axis.y(0)} stroke="var(--muted)" strokeWidth={2} strokeDasharray="4 5" />
          <polyline points={known.map((k) => `${x(k.i)},${axis.y(k.left)}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
          {last && <circle cx={x(last.i)} cy={axis.y(last.left)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />}
        </svg>
        {d && hover !== null && (
          <Tip x={x(hover)}>
            <p className="font-medium">{fmtDate(d.date, "EEE, MMM d")}</p>
            {d.left !== null && (
              <p>
                {d.left} {unit} left
              </p>
            )}
            <p className="text-muted">Even pace: {d.ideal.toFixed(1)}</p>
          </Tip>
        )}
      </div>
    </div>
  );
}

function Bars({ series, groups }: { series: { name: string; color: string }[]; groups: { label: string; values: number[] }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const axis = scale(Math.max(1, ...groups.flatMap((g) => g.values)));
  const band = plotW / groups.length;
  const bar = Math.min(24, (band * 0.6) / series.length);
  const base = axis.y(0);
  const active = hover === null ? undefined : groups[hover];
  return (
    <div>
      {series.length > 1 && <Legend items={series} />}
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={groups.map((g) => `${g.label}: ${g.values.join(", ")}`).join("; ")} className="w-full" onPointerLeave={() => setHover(null)}>
          <Grid {...axis} />
          {groups.map((g, i) => {
            const mid = PAD.left + band * (i + 0.5);
            const left = mid - (bar * series.length + 2 * (series.length - 1)) / 2;
            return (
              <g key={g.label} onPointerEnter={() => setHover(i)}>
                <rect x={mid - band / 2} y={PAD.top} width={band} height={plotH} fill={hover === i ? "var(--surface-2)" : "transparent"} />
                {g.values.map((v, j) => {
                  const bx = left + j * (bar + 2);
                  const top = axis.y(v);
                  const r = Math.min(4, base - top);
                  return v > 0 ? (
                    <path key={j} fill={series[j]!.color} d={`M${bx},${base}V${top + r}Q${bx},${top} ${bx + r},${top}H${bx + bar - r}Q${bx + bar},${top} ${bx + bar},${top + r}V${base}Z`} />
                  ) : null;
                })}
                <text x={mid} y={H - 8} textAnchor="middle" className="fill-muted text-[11px]">
                  {g.label}
                </text>
              </g>
            );
          })}
        </svg>
        {active && hover !== null && (
          <Tip x={PAD.left + band * (hover + 0.5)}>
            <p className="font-medium">{active.label}</p>
            {series.map((x, j) => (
              <p key={x.name}>
                {x.name}: {active.values[j]}
              </p>
            ))}
          </Tip>
        )}
      </div>
    </div>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-muted hover:text-fg">Show as table</summary>
      <table className="mt-2 w-full tabular-nums">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            {head.map((h) => (
              <th key={h} className="py-1 font-medium first-letter:uppercase">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b border-line last:border-0">
              {r.map((c, i) => (
                <td key={i} className="py-1">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
