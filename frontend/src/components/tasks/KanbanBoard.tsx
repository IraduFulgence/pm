"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import type { ID, Task, TaskStatus } from "@/lib/types";
import { TASK_STATUSES, cn } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { sortByOrder, useStore } from "@/store/useStore";
import { useUI, type NewTaskDefaults } from "@/store/useUI";
import { TaskCard } from "./TaskCard";

type Columns = Record<TaskStatus, ID[]>;

function buildColumns(tasks: Task[]): Columns {
  const cols = Object.fromEntries(TASK_STATUSES.map((s) => [s.id, [] as ID[]])) as Columns;
  [...tasks].sort(sortByOrder).forEach((t) => cols[t.status].push(t.id));
  return cols;
}

/**
 * Drag-and-drop Kanban board.
 * - Desktop: drag with the mouse.
 * - Mobile/tablet: press and hold a card (~200ms) then drag; columns scroll horizontally with snap.
 * - Keyboard: focus a card, press Space to pick up, arrows to move, Space to drop.
 */
export function KanbanBoard({
  tasks,
  newTask,
  wipLimits = {},
  hideBacklog = false,
  showProject = true,
}: {
  tasks: Task[];
  /** Preset fields for tasks added from a column */
  newTask?: NewTaskDefaults;
  /** Most tasks allowed per column; columns over their limit are highlighted */
  wipLimits?: Partial<Record<TaskStatus, number>>;
  /** Sprints have no backlog column */
  hideBacklog?: boolean;
  showProject?: boolean;
}) {
  const moveTask = useStore((s) => s.moveTask);
  const openTask = useUI((s) => s.openTask);
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  // While dragging we keep a local copy of the columns so cards can move between
  // columns live; otherwise the columns are derived straight from the store.
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<ID | null>(null);
  const storeColumns = useMemo(() => buildColumns(tasks), [tasks]);
  const columns = dragColumns ?? storeColumns;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findContainer = (id: ID): TaskStatus | undefined => {
    if (id in columns) return id as TaskStatus;
    return (Object.keys(columns) as TaskStatus[]).find((k) => columns[k].includes(id));
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDragColumns(storeColumns);
    if (navigator.vibrate) navigator.vibrate(10);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findContainer(String(active.id));
    const to = findContainer(String(over.id));
    if (!from || !to || from === to) return;
    setDragColumns((current) => {
      const prev = current ?? storeColumns;
      const fromItems = prev[from].filter((x) => x !== active.id);
      const toItems = [...prev[to]];
      const overIndex = toItems.indexOf(String(over.id));
      const index = overIndex >= 0 ? overIndex : toItems.length;
      toItems.splice(index, 0, String(active.id));
      return { ...prev, [from]: fromItems, [to]: toItems };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    setActiveId(null);
    setDragColumns(null);
    if (!over) return;
    const container = findContainer(id);
    const overContainer = findContainer(String(over.id));
    if (!container || !overContainer) return;

    let items = columns[container];
    if (container === overContainer) {
      const oldIndex = items.indexOf(id);
      const newIndex = items.indexOf(String(over.id));
      if (newIndex >= 0 && oldIndex !== newIndex) items = arrayMove(items, oldIndex, newIndex);
    }
    const idx = items.indexOf(id);
    const prevId = items[idx - 1] ?? null;
    const nextId = items[idx + 1] ?? null;
    const original = byId.get(id);
    const changed = !original || original.status !== container || idx !== storeColumns[container].indexOf(id);
    if (changed) moveTask(id, container, prevId, nextId);
  };

  const activeTask = activeId ? byId.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setDragColumns(null);
      }}
    >
      <div className="scroll-thin -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:snap-none lg:px-0">
        {TASK_STATUSES.filter((s) => !hideBacklog || s.id !== "backlog").map((s) => (
          <Column
            key={s.id}
            status={s.id}
            label={s.label}
            dot={s.dot}
            ids={columns[s.id]}
            byId={byId}
            newTask={newTask}
            limit={wipLimits[s.id]}
            showProject={showProject}
            onOpen={openTask}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
        {activeTask ? <TaskCard task={activeTask} overlay showProject={showProject} /> : null}
      </DragOverlay>
    </DndContext>
  );
}

function Column({
  status,
  label,
  dot,
  ids,
  byId,
  newTask,
  limit,
  showProject,
  onOpen,
}: {
  status: TaskStatus;
  label: string;
  dot: string;
  ids: ID[];
  byId: Map<ID, Task>;
  newTask?: NewTaskDefaults;
  limit?: number;
  showProject: boolean;
  onOpen: (id: ID) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const openNewTask = useUI((s) => s.openNewTask);
  const { canManage, canWorkOn } = usePermissions();
  const over = limit !== undefined && ids.length > limit;
  const hours = ids.reduce((sum, id) => sum + (byId.get(id)?.estimateHours ?? 0), 0);

  return (
    <section
      className={cn(
        "flex w-[85vw] max-w-[320px] shrink-0 snap-center flex-col rounded-xl bg-surface-2/70 sm:w-72 lg:w-auto lg:min-w-[200px] lg:flex-1",
        over && "ring-2 ring-rose-500/60 ring-inset",
      )}
    >
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        <span className={cn("h-2 w-2 rounded-full", dot)} />
        <h3 className="text-sm font-semibold whitespace-nowrap">{label}</h3>
        <span
          title={limit ? `Limit of ${limit} tasks${over ? ", exceeded" : ""}` : undefined}
          className={cn("rounded-md bg-surface px-1.5 text-xs whitespace-nowrap text-muted", over && "bg-rose-600 font-medium text-white")}
        >
          {ids.length}
          {limit !== undefined && ` / ${limit}`}
        </span>
        {hours > 0 && limit === undefined && <span className="text-[11px] text-muted">{hours}h</span>}
        {canManage && (
          <button
            onClick={() => openNewTask({ ...newTask, status })}
            className="ml-auto rounded-md p-1 text-muted hover:bg-surface hover:text-fg"
            aria-label={`Add task to ${label}`}
          >
            <Plus size={16} />
          </button>
        )}
      </header>
      <SortableContext id={status} items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={cn(
            "scroll-thin flex min-h-[120px] flex-1 flex-col gap-2 overflow-y-auto rounded-b-xl px-2 pb-2 transition-colors lg:max-h-[calc(100dvh-230px)]",
            isOver && "bg-accent/5",
          )}
        >
          {ids.map((id) => {
            const t = byId.get(id);
            return t ? <SortableCard key={id} task={t} movable={canWorkOn(t)} showProject={showProject} onOpen={onOpen} /> : null;
          })}
          {ids.length === 0 && (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-line py-8 text-xs text-muted">Drop tasks here</div>
          )}
        </div>
      </SortableContext>
    </section>
  );
}

function SortableCard({ task, movable, showProject, onOpen }: { task: Task; movable: boolean; showProject: boolean; onOpen: (id: ID) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { status: task.status },
    disabled: { draggable: !movable },
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, touchAction: "manipulation" }}
      {...attributes}
      aria-disabled={undefined} // locked for dragging, but it still opens
      {...listeners}
      onClick={() => onOpen(task.id)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter") onOpen(task.id);
      }}
      className={cn("rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent", movable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}
    >
      <TaskCard task={task} dragging={isDragging} showProject={showProject} />
    </div>
  );
}
