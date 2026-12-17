"use client";

import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { ChevronLeft, ChevronRight, Flag, Plus } from "lucide-react";
import { useState } from "react";
import { Button, PageHeader, Select } from "@/components/ui";
import type { Task } from "@/lib/types";
import { cn, priorityMeta, statusDot, toISODate } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export default function CalendarPage() {
  const s = useStore();
  const { canManage } = usePermissions();
  const { openTask, openNewTask, projectFilter, setProjectFilter } = useUI();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => new Date());
  const [dragging, setDragging] = useState<Task | null>(null);

  const weekStartsOn = s.settings.weekStartsOn;
  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn }), end: endOfWeek(endOfMonth(month), { weekStartsOn }) });
  const tasks = s.tasks.filter((t) => t.dueDate && (projectFilter === "all" || t.projectId === projectFilter));
  const milestones = s.milestones.filter((m) => projectFilter === "all" || m.projectId === projectFilter);
  const color = (t: Task) => s.projects.find((p) => p.id === t.projectId)?.color ?? "#888";
  const onDay = (d: Date) => tasks.filter((t) => t.dueDate === toISODate(d));
  const msOnDay = (d: Date) => milestones.filter((m) => m.dueDate === toISODate(d));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (!over) return;
    s.updateTask(String(active.id), { dueDate: String(over.id) });
  };

  const weekdays = days.slice(0, 7).map((d) => format(d, "EEE"));
  const selectedTasks = onDay(selected);
  const selectedMs = msOnDay(selected);

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle={canManage ? "Tasks by due date. Drag a task to another day to reschedule it." : "Tasks by due date."}
        actions={
          <>
            <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="w-44">
              <option value="all">All projects</option>
              {s.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            {canManage && (
              <Button variant="primary" onClick={() => openNewTask({ dueDate: toISODate(selected) })}>
                <Plus size={16} /> Task
              </Button>
            )}
          </>
        }
      />

      <div className="mb-3 flex items-center gap-2">
        <Button size="icon" onClick={() => setMonth((m) => subMonths(m, 1))} aria-label="Previous month">
          <ChevronLeft size={16} />
        </Button>
        <Button size="icon" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Next month">
          <ChevronRight size={16} />
        </Button>
        <h2 className="text-lg font-semibold">{format(month, "MMMM yyyy")}</h2>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            setMonth(startOfMonth(new Date()));
            setSelected(new Date());
          }}
        >
          Today
        </Button>
      </div>

      <DndContext sensors={sensors} onDragStart={({ active }) => setDragging(tasks.find((t) => t.id === active.id) ?? null)} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="grid grid-cols-7 border-b border-line text-center text-[11px] font-medium text-muted">
            {weekdays.map((w) => (
              <div key={w} className="py-2">
                <span className="sm:hidden">{w[0]}</span>
                <span className="hidden sm:inline">{w}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => (
              <DayCell
                key={d.toISOString()}
                day={d}
                inMonth={isSameMonth(d, month)}
                isToday={isSameDay(d, new Date())}
                isSelected={isSameDay(d, selected)}
                tasks={onDay(d)}
                milestones={msOnDay(d).map((m) => m.title)}
                color={color}
                onSelect={() => setSelected(d)}
                onOpen={openTask}
              />
            ))}
          </div>
        </div>
        <DragOverlay>
          {dragging ? (
            <div className="rounded-md px-2 py-1 text-xs font-medium text-white shadow-xl" style={{ background: color(dragging) }}>
              {dragging.title}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Agenda for the selected day (primary view on mobile) */}
      <div className="mt-4">
        <h3 className="mb-2 text-sm font-semibold">{format(selected, "EEEE, MMMM d")}</h3>
        {!selectedTasks.length && !selectedMs.length && <p className="text-sm text-muted">Nothing due.</p>}
        <ul className="space-y-1.5">
          {selectedMs.map((m) => (
            <li key={m.id} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <Flag size={14} className="text-violet-500" /> {m.title}
            </li>
          ))}
          {selectedTasks.map((t) => (
            <li key={t.id}>
              <button onClick={() => openTask(t.id)} className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-left text-sm hover:bg-surface-2">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", statusDot(t.status))} />
                <span className={cn("truncate", t.status === "done" && "text-muted line-through")}>{t.title}</span>
                <span className={cn("ml-auto rounded px-1.5 text-[11px]", priorityMeta(t.priority).cls)}>{priorityMeta(t.priority).label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function DayCell({
  day,
  inMonth,
  isToday,
  isSelected,
  tasks,
  milestones,
  color,
  onSelect,
  onOpen,
}: {
  day: Date;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  tasks: Task[];
  milestones: string[];
  color: (t: Task) => string;
  onSelect: () => void;
  onOpen: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: toISODate(day) });
  return (
    <div
      ref={setNodeRef}
      onClick={onSelect}
      className={cn(
        "min-h-14 cursor-pointer border-b border-r border-line p-1 text-left transition-colors sm:min-h-28 sm:p-1.5 [&:nth-child(7n)]:border-r-0",
        !inMonth && "bg-surface-2/40 text-muted",
        isOver && "bg-accent/10",
        isSelected && "ring-2 ring-inset ring-accent/50",
      )}
    >
      <div className="flex items-center justify-between">
        <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-xs", isToday && "bg-accent font-semibold text-accent-fg")}>{format(day, "d")}</span>
        {milestones.length > 0 && <Flag size={12} className="text-violet-500" />}
      </div>
      {/* Mobile: dots */}
      <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
        {tasks.slice(0, 4).map((t) => (
          <span key={t.id} className="h-1.5 w-1.5 rounded-full" style={{ background: color(t) }} />
        ))}
      </div>
      {/* Desktop: draggable chips */}
      <div className="mt-1 hidden space-y-1 sm:block">
        {tasks.slice(0, 3).map((t) => (
          <Chip key={t.id} task={t} color={color(t)} onOpen={() => onOpen(t.id)} />
        ))}
        {tasks.length > 3 && <p className="px-1 text-[10px] text-muted">+{tasks.length - 3} more</p>}
      </div>
    </div>
  );
}

function Chip({ task, color, onOpen }: { task: Task; color: string; onOpen: () => void }) {
  const { canManage } = usePermissions();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id, disabled: !canManage });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      aria-disabled={undefined} // locked for dragging, but it still opens
      {...listeners}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      className={cn(canManage ? "cursor-grab" : "cursor-pointer", "truncate rounded px-1.5 py-0.5 text-[11px] font-medium text-white", isDragging && "opacity-30", task.status === "done" && "line-through opacity-60")}
      style={{ background: color }}
      title={task.title}
    >
      {task.title}
    </div>
  );
}
