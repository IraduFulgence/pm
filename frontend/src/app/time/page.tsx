"use client";

import { addWeeks, eachDayOfInterval, endOfWeek, format, isSameDay, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight, Play, Plus, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Stat, useSubmit } from "@/components/ui";
import { cn, fmtDate, toISODate } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { taskKeyOf, useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export default function TimePage() {
  const s = useStore();
  const { canManage, canWorkOn } = usePermissions();
  const openTask = useUI((u) => u.openTask);
  const [week, setWeek] = useState(() => startOfWeek(new Date(), { weekStartsOn: s.settings.weekStartsOn }));
  const [member, setMember] = useState<string>(s.members.some((m) => m.id === s.settings.currentUserId) ? s.settings.currentUserId : "all");
  const [logging, setLogging] = useState(false);

  const days = eachDayOfInterval({ start: week, end: endOfWeek(week, { weekStartsOn: s.settings.weekStartsOn }) });
  const dayKeys = days.map(toISODate);
  const entries = s.timeEntries.filter((e) => dayKeys.includes(e.date) && (member === "all" || e.memberId === member));
  const total = entries.reduce((a, e) => a + e.hours, 0);
  const billable = entries.filter((e) => e.billable).reduce((a, e) => a + e.hours, 0);
  const capacity = member === "all" ? s.members.reduce((a, m) => a + m.capacityHours, 0) : (s.members.find((m) => m.id === member)?.capacityHours ?? 40);
  const perDay = dayKeys.map((k) => entries.filter((e) => e.date === k).reduce((a, e) => a + e.hours, 0));
  const maxDay = Math.max(8, ...perDay);

  // Timesheet rows: one per task with hours per day
  const taskIds = Array.from(new Set(entries.map((e) => e.taskId)));

  return (
    <>
      <PageHeader
        title="Time tracking"
        subtitle="Weekly timesheet. Start a timer from any task, or log hours manually."
        actions={
          <>
            {canManage && (
              <Select value={member} onChange={(e) => setMember(e.target.value)} className="w-44">
                <option value="all">Whole team</option>
                {s.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
            <Button variant="primary" onClick={() => setLogging(true)} disabled={!s.tasks.some(canWorkOn)}>
              <Plus size={16} /> Log time
            </Button>
          </>
        }
      />

      <div className="mb-4 flex items-center gap-2">
        <Button size="icon" onClick={() => setWeek((w) => addWeeks(w, -1))} aria-label="Previous week">
          <ChevronLeft size={16} />
        </Button>
        <Button size="icon" onClick={() => setWeek((w) => addWeeks(w, 1))} aria-label="Next week">
          <ChevronRight size={16} />
        </Button>
        <h2 className="font-semibold">
          {format(days[0]!, "MMM d")} – {format(days[6]!, "MMM d, yyyy")}
        </h2>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total hours" value={total.toFixed(1)} hint={`of ${capacity}h capacity`} />
        <Stat label="Billable" value={billable.toFixed(1)} hint={`${total ? Math.round((billable / total) * 100) : 0}% of total`} />
        <Stat label="Tasks worked on" value={taskIds.length} />
        <RunningTimerStat />
      </div>

      <Card className="mb-4 p-4">
        <h3 className="mb-3 text-sm font-semibold">Hours per day</h3>
        <div className="flex h-32 items-end gap-2">
          {days.map((d, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] text-muted">{perDay[i] ? perDay[i]!.toFixed(1) : ""}</span>
              <div className={cn("w-full max-w-10 rounded-t bg-accent/80", isSameDay(d, new Date()) && "bg-accent")} style={{ height: `${(perDay[i]! / maxDay) * 88}px`, minHeight: perDay[i] ? 3 : 0 }} />
              <span className={cn("text-[11px] text-muted", isSameDay(d, new Date()) && "font-semibold text-fg")}>{format(d, "EEE")}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Timesheet grid (desktop) */}
      <Card className="mb-4 hidden overflow-x-auto md:block">
        {taskIds.length ? (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium">Task</th>
                {days.map((d) => (
                  <th key={d.toISOString()} className="w-16 px-2 py-2 text-center font-medium">
                    {format(d, "EEE d")}
                  </th>
                ))}
                <th className="w-16 px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {taskIds.map((id) => {
                const t = s.tasks.find((x) => x.id === id);
                const rowTotal = entries.filter((e) => e.taskId === id).reduce((a, e) => a + e.hours, 0);
                return (
                  <tr key={id} className="border-b border-line last:border-0">
                    <td className="max-w-0 px-3 py-2">
                      <button onClick={() => t && openTask(t.id)} className="flex w-full items-center gap-2 truncate text-left hover:text-accent">
                        <span className="font-mono text-[11px] text-muted">{t ? taskKeyOf(t, s.projects) : ""}</span>
                        <span className="truncate">{t?.title ?? "Deleted task"}</span>
                      </button>
                    </td>
                    {dayKeys.map((k) => {
                      const h = entries.filter((e) => e.taskId === id && e.date === k).reduce((a, e) => a + e.hours, 0);
                      return (
                        <td key={k} className={cn("px-2 text-center tabular-nums", !h && "text-muted/40")}>
                          {h ? h.toFixed(1) : "·"}
                        </td>
                      );
                    })}
                    <td className="px-3 text-right font-medium tabular-nums">{rowTotal.toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="p-4">
            <Empty title="No time logged this week" />
          </div>
        )}
      </Card>

      {/* Entries list */}
      <Card>
        <div className="border-b border-line p-3 text-sm font-semibold">Entries</div>
        {entries.length ? (
          <ul className="divide-y divide-line">
            {[...entries]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((e) => {
                const t = s.tasks.find((x) => x.id === e.taskId);
                const m = s.members.find((x) => x.id === e.memberId);
                return (
                  <li key={e.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <Avatar member={m} size={26} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{t?.title ?? "Deleted task"}</p>
                      <p className="truncate text-xs text-muted">
                        {fmtDate(e.date, "EEE, MMM d")} {e.note && `· ${e.note}`}
                      </p>
                    </div>
                    {e.billable && <Badge className="hidden bg-emerald-500/15 text-emerald-600 sm:inline-flex">Billable</Badge>}
                    <span className="w-12 text-right font-medium tabular-nums">{e.hours.toFixed(1)}h</span>
                    <button onClick={() => s.deleteTimeEntry(e.id)} className="text-muted hover:text-rose-600" aria-label="Delete entry">
                      <Trash2 size={14} />
                    </button>
                  </li>
                );
              })}
          </ul>
        ) : (
          <p className="p-4 text-sm text-muted">No entries for this week.</p>
        )}
      </Card>

      {logging && <LogTimeModal onClose={() => setLogging(false)} />}
    </>
  );
}

function RunningTimerStat() {
  const s = useStore();
  const task = s.tasks.find((t) => t.id === s.timer?.taskId);
  const [pick, setPick] = useState("");
  const { canWorkOn } = usePermissions();
  const open = s.tasks.filter((t) => t.status !== "done" && canWorkOn(t));
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
      <span className="text-xs font-medium text-muted">Timer</span>
      {task ? (
        <>
          <p className="truncate text-sm font-medium">{task.title}</p>
          <Button size="sm" variant="danger" onClick={s.stopTimer}>
            <Square size={12} className="fill-current" /> Stop & log
          </Button>
        </>
      ) : (
        <div className="flex gap-1.5">
          <Select value={pick} onChange={(e) => setPick(e.target.value)} className="h-8 text-xs">
            <option value="">Pick a task…</option>
            {open.map((t) => (
              <option key={t.id} value={t.id}>
                {taskKeyOf(t, s.projects)} {t.title}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="primary" disabled={!pick} onClick={() => s.startTimer(pick)} aria-label="Start timer">
            <Play size={12} />
          </Button>
        </div>
      )}
    </div>
  );
}

function LogTimeModal({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const { canManage, canWorkOn } = usePermissions();
  const tasks = s.tasks.filter(canWorkOn);
  const { busy, submit } = useSubmit();
  const [f, setF] = useState({ taskId: (tasks.find((t) => t.status !== "done") ?? tasks[0])?.id ?? "", date: toISODate(new Date()), hours: "", note: "", billable: true, memberId: (s.members.find((m) => m.id === s.settings.currentUserId) ?? s.members[0])?.id ?? "" });
  return (
    <Modal open onClose={onClose} title="Log time">
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!f.taskId || !(Number(f.hours) > 0)) return;
          void submit(() => s.addTimeEntry({ ...f, hours: Number(f.hours) }), onClose);
        }}
      >
        <Field label="Task" className="col-span-2">
          <Select value={f.taskId} onChange={(e) => setF({ ...f, taskId: e.target.value })}>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {taskKeyOf(t, s.projects)} · {t.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date">
          <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="Hours">
          <Input autoFocus type="number" min={0.25} max={24} step={0.25} required value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} />
        </Field>
        <Field label="Member">
          <Select disabled={!canManage} value={f.memberId} onChange={(e) => setF({ ...f, memberId: e.target.value })}>
            {s.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input type="checkbox" checked={f.billable} onChange={(e) => setF({ ...f, billable: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
          Billable
        </label>
        <Field label="Note" className="col-span-2">
          <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="What did you work on?" />
        </Field>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Log time
          </Button>
        </div>
      </form>
    </Modal>
  );
}
