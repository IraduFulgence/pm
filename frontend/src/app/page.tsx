"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Eye, EyeOff, GripVertical, LayoutGrid, RotateCcw } from "lucide-react";
import { useState } from "react";
import { WIDGETS } from "@/components/dashboard/Widgets";
import { PendingDeletions } from "@/components/projects/DeletionRequest";
import { Button, Card, PageHeader } from "@/components/ui";
import type { WidgetId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { DEFAULT_WIDGETS, useStore } from "@/store/useStore";

const MANAGER_WIDGETS: WidgetId[] = ["workload", "risks"];

export default function DashboardPage() {
  const settings = useStore((s) => s.settings);
  const { user: me, canManage } = usePermissions();
  const { setWidgetOrder, toggleWidget, updateSettings } = useStore();
  const [customize, setCustomize] = useState(false);
  const [activeId, setActiveId] = useState<WidgetId | null>(null);

  // Include any widgets added in newer versions that aren't in the saved order yet
  const order = [...settings.dashboardWidgets, ...DEFAULT_WIDGETS.filter((w) => !settings.dashboardWidgets.includes(w))];
  const allowed = order.filter((w) => canManage || !MANAGER_WIDGETS.includes(w));
  const visible = allowed.filter((w) => !settings.hiddenWidgets.includes(w));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    setWidgetOrder(arrayMove(order, order.indexOf(active.id as WidgetId), order.indexOf(over.id as WidgetId)));
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader
        title={`${greeting}, ${me?.name.split(" ")[0] ?? "there"}`}
        subtitle="Here's what's happening across your projects. Drag widgets by their handle to rearrange."
        actions={
          <>
            <Button variant={customize ? "primary" : "secondary"} onClick={() => setCustomize((v) => !v)}>
              <LayoutGrid size={16} /> {customize ? "Done" : "Customize"}
            </Button>
          </>
        }
      />

      <PendingDeletions />

      {customize && (
        <Card className="mb-4 p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">Widgets</p>
            <Button size="sm" variant="ghost" onClick={() => updateSettings({ dashboardWidgets: DEFAULT_WIDGETS, hiddenWidgets: [] })}>
              <RotateCcw size={14} /> Reset layout
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {allowed.map((id) => {
              const hidden = settings.hiddenWidgets.includes(id);
              return (
                <button
                  key={id}
                  onClick={() => toggleWidget(id)}
                  className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs", hidden ? "border-line text-muted" : "border-accent bg-accent/10")}
                >
                  {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                  {WIDGETS[id].title}
                </button>
              );
            })}
          </div>
        </Card>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={({ active }) => setActiveId(active.id as WidgetId)}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <SortableContext items={visible} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((id) => (
              <SortableWidget key={id} id={id} customize={customize} onHide={() => toggleWidget(id)} />
            ))}
          </div>
        </SortableContext>
        <DragOverlay>
          {activeId ? (
            <Card className="p-4 opacity-90 shadow-2xl ring-2 ring-accent/40">
              <p className="text-sm font-semibold">{WIDGETS[activeId].title}</p>
            </Card>
          ) : null}
        </DragOverlay>
      </DndContext>
    </>
  );
}

function SortableWidget({ id, customize, onHide }: { id: WidgetId; customize: boolean; onHide: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const w = WIDGETS[id];
  const bare = id === "stats";
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(w.span, isDragging && "opacity-40", customize && "rounded-xl ring-2 ring-dashed ring-accent/30")}
    >
      <div className={cn(!bare && "h-full rounded-xl border border-line bg-surface p-4")}>
        <div className={cn("mb-3 flex items-center gap-2", bare && "mb-2")}>
          <button
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Drag ${w.title} widget`}
            className="-ml-1 cursor-grab touch-none rounded p-0.5 text-muted hover:bg-surface-2 hover:text-fg active:cursor-grabbing"
          >
            <GripVertical size={16} />
          </button>
          <h2 className="text-sm font-semibold">{w.title}</h2>
          {customize && (
            <button onClick={onHide} className="ml-auto text-xs text-muted hover:text-rose-600">
              Hide
            </button>
          )}
        </div>
        {w.render()}
      </div>
    </div>
  );
}
