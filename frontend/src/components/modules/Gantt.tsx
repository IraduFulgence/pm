"use client";

import { addDays, differenceInCalendarDays, eachDayOfInterval, format, isWeekend, startOfDay } from "date-fns";
import { Flag } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Segmented } from "@/components/ui";
import type { Task } from "@/lib/types";
import { cn, parseDate, toISODate } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { taskKeyOf, useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

type Zoom = "day" | "week" | "month";
const PX: Record<Zoom, number> = { day: 40, week: 18, month: 7 };
const ROW = 36;

/**
 * Gantt timeline. Drag a bar to move a task in time; drag its right edge to change the due date.
 * Tasks without dates are listed as "unscheduled" and can be scheduled from the task drawer.
 */
export function Gantt({ projectId }: { projectId?: string }) {
  const s = useStore();
  const openTask = useUI((u) => u.openTask);
  const [zoom, setZoom] = useState<Zoom>("week");
  const [hideDone, setHideDone] = useState(false);
  const px = PX[zoom];

  const projects = s.projects.filter((p) => !projectId || p.id === projectId);
  const scheduled = s.tasks.filter((t) => (!projectId || t.projectId === projectId) && t.startDate && t.dueDate && !(hideDone && t.status === "done"));
  const unscheduled = s.tasks.filter((t) => (!projectId || t.projectId === projectId) && (!t.startDate || !t.dueDate) && t.status !== "done");
  const milestones = s.milestones.filter((m) => !projectId || m.projectId === projectId);

  const today = startOfDay(new Date());
  const { start, days } = useMemo(() => {
    const dates = [
      ...scheduled.flatMap((t) => [parseDate(t.startDate)!, parseDate(t.dueDate)!]),
      ...milestones.map((m) => parseDate(m.dueDate)!),
      today,
    ];
    const min = addDays(new Date(Math.min(...dates.map((d) => d.getTime()))), -3);
    const max = addDays(new Date(Math.max(...dates.map((d) => d.getTime()))), 7);
    return { start: startOfDay(min), days: eachDayOfInterval({ start: min, end: max }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduled.length, milestones.length, s.tasks]);

  const x = (iso: string) => differenceInCalendarDays(parseDate(iso)!, start) * px;
  const width = days.length * px;

  const rows: ({ type: "project"; id: string; name: string; color: string } | { type: "task"; task: Task; color: string })[] = [];
  projects.forEach((p) => {
    const pt = scheduled.filter((t) => t.projectId === p.id).sort((a, b) => a.startDate!.localeCompare(b.startDate!));
    if (!projectId) rows.push({ type: "project", id: p.id, name: p.name, color: p.color });
    pt.forEach((t) => rows.push({ type: "task", task: t, color: p.color }));
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const todayOffset = differenceInCalendarDays(today, start) * px;

  // Open the chart scrolled to "today" (and keep it there when zoom changes)
  useEffect(() => {
    scrollRef.current?.scrollTo({ left: Math.max(0, todayOffset - 160) });
  }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented
          value={zoom}
          onChange={setZoom}
          options={[
            { value: "day", label: "Days" },
            { value: "week", label: "Weeks" },
            { value: "month", label: "Months" },
          ]}
        />
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="accent-[var(--accent)]" />
          Hide done
        </label>
        <button
          className="ml-auto text-sm text-accent"
          onClick={() => scrollRef.current?.scrollTo({ left: Math.max(0, todayOffset - 160), behavior: "smooth" })}
        >
          Jump to today
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div ref={scrollRef} className="scroll-thin relative overflow-x-auto">
          <div className="flex" style={{ width: width + 180 }}>
            {/* Sticky labels column */}
            <div className="sticky left-0 z-20 w-[130px] shrink-0 border-r border-line bg-surface sm:w-[180px]">
              <div className="h-12 border-b border-line" />
              {rows.map((r) =>
                r.type === "project" ? (
                  <div key={"p" + r.id} style={{ height: ROW }} className="flex items-center gap-2 border-b border-line bg-surface-2/60 px-3 text-xs font-semibold">
                    <span className="h-2 w-2 rounded-sm" style={{ background: r.color }} />
                    <span className="truncate">{r.name}</span>
                  </div>
                ) : (
                  <button
                    key={r.task.id}
                    onClick={() => openTask(r.task.id)}
                    style={{ height: ROW }}
                    className="flex w-full items-center gap-2 border-b border-line px-3 text-left text-xs hover:bg-surface-2"
                  >
                    <span className="hidden shrink-0 whitespace-nowrap font-mono text-[10px] text-muted sm:inline">{taskKeyOf(r.task, s.projects)}</span>
                    <span className="truncate">{r.task.title}</span>
                  </button>
                ),
              )}
              {milestones.length > 0 && (
                <div style={{ height: ROW }} className="flex items-center gap-2 px-3 text-xs font-semibold">
                  <Flag size={12} className="text-violet-500" /> Milestones
                </div>
              )}
            </div>

            {/* Chart */}
            <div className="relative" style={{ width }}>
              {/* Header */}
              <div className="sticky top-0 z-10 h-12 border-b border-line bg-surface">
                <div className="flex h-6">
                  {days.map((d, i) =>
                    d.getDate() === 1 || i === 0 ? (
                      <div key={i} className="absolute h-6 border-l border-line pl-1 text-[11px] font-medium" style={{ left: i * px }}>
                        {format(d, "MMM yyyy")}
                      </div>
                    ) : null,
                  )}
                </div>
                <div className="relative h-6">
                  {days.map((d, i) => {
                    const show = zoom === "day" || (zoom === "week" && d.getDay() === 1) || (zoom === "month" && (d.getDate() === 1 || d.getDate() === 15));
                    return show ? (
                      <div key={i} className="absolute text-[10px] text-muted" style={{ left: i * px + 2 }}>
                        {zoom === "day" ? format(d, "EEEEE d") : format(d, "d")}
                      </div>
                    ) : null;
                  })}
                </div>
              </div>

              {/* Grid background */}
              <div className="pointer-events-none absolute inset-x-0 top-12 bottom-0">
                {days.map((d, i) =>
                  isWeekend(d) && zoom !== "month" ? <div key={i} className="absolute inset-y-0 bg-surface-2/60" style={{ left: i * px, width: px }} /> : null,
                )}
                <div className="absolute inset-y-0 z-10 w-0.5 bg-rose-500/70" style={{ left: differenceInCalendarDays(today, start) * px + px / 2 }} />
              </div>

              {rows.map((r) =>
                r.type === "project" ? (
                  <div key={"p" + r.id} style={{ height: ROW }} className="border-b border-line bg-surface-2/40" />
                ) : (
                  <div key={r.task.id} style={{ height: ROW }} className="relative border-b border-line">
                    <Bar task={r.task} color={r.color} left={x(r.task.startDate!)} px={px} onOpen={() => openTask(r.task.id)} />
                  </div>
                ),
              )}
              {milestones.length > 0 && (
                <div style={{ height: ROW }} className="relative">
                  {milestones.map((m) => (
                    <div
                      key={m.id}
                      title={`${m.title} · ${format(parseDate(m.dueDate)!, "MMM d")}`}
                      className={cn("absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-sm", m.done ? "bg-emerald-500" : "bg-violet-500")}
                      style={{ left: x(m.dueDate) + px / 2 }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        {!rows.some((r) => r.type === "task") && <p className="p-6 text-center text-sm text-muted">No scheduled tasks. Give tasks a start and due date to see them here.</p>}
      </div>

      {unscheduled.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold">Unscheduled ({unscheduled.length})</h3>
          <div className="flex flex-wrap gap-2">
            {unscheduled.map((t) => (
              <button key={t.id} onClick={() => openTask(t.id)} className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs hover:bg-surface-2">
                {t.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Bar({ task, color, left, px, onOpen }: { task: Task; color: string; left: number; px: number; onOpen: () => void }) {
  const updateTask = useStore((s) => s.updateTask);
  const { canManage } = usePermissions();
  const [drag, setDrag] = useState<{ mode: "move" | "resize"; startX: number; dx: number } | null>(null);
  const span = differenceInCalendarDays(parseDate(task.dueDate)!, parseDate(task.startDate)!) + 1;
  const deltaDays = drag ? Math.round(drag.dx / px) : 0;
  const w = Math.max(px, (span + (drag?.mode === "resize" ? deltaDays : 0)) * px);
  const l = left + (drag?.mode === "move" ? deltaDays * px : 0);

  const onDown = (mode: "move" | "resize") => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!canManage) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ mode, startX: e.clientX, dx: 0 });
  };
  const onMove = (e: React.PointerEvent) => drag && setDrag({ ...drag, dx: e.clientX - drag.startX });
  const onUp = () => {
    if (!drag) return;
    const d = Math.round(drag.dx / px);
    if (Math.abs(drag.dx) < 4) onOpen();
    else if (d !== 0) {
      const s = parseDate(task.startDate)!;
      const e = parseDate(task.dueDate)!;
      if (drag.mode === "move") updateTask(task.id, { startDate: toISODate(addDays(s, d)), dueDate: toISODate(addDays(e, d)) });
      else {
        const newDue = addDays(e, d);
        updateTask(task.id, { dueDate: toISODate(newDue < s ? s : newDue) });
      }
    }
    setDrag(null);
  };

  const done = task.status === "done";
  return (
    <div
      onPointerDown={onDown("move")}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => setDrag(null)}
      onClick={canManage ? undefined : onOpen}
      className={cn(
        "absolute top-1.5 flex h-6 items-center overflow-hidden rounded-md text-[11px] font-medium text-white shadow-sm select-none",
        canManage ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-pointer",
        drag && "z-20 ring-2 ring-accent/50",
      )}
      style={{ left, width: w, transform: `translateX(${l - left}px)`, background: color, opacity: done ? 0.55 : 1 }}
      title={`${task.title}: ${task.startDate} → ${task.dueDate}`}
    >
      <span className="truncate px-2">{task.title}</span>
      {canManage && <span onPointerDown={onDown("resize")} className="absolute inset-y-0 right-0 w-2.5 cursor-ew-resize bg-black/15" aria-label="Resize" />}
    </div>
  );
}
