"use client";

import { Columns3, List, Plus } from "lucide-react";
import { useState } from "react";
import { KanbanBoard } from "@/components/tasks/KanbanBoard";
import { TaskFilterBar, useTaskFilters } from "@/components/tasks/TaskFilters";
import { TaskTable } from "@/components/tasks/TaskTable";
import { Button, PageHeader, Segmented } from "@/components/ui";
import { usePermissions } from "@/store/useAuth";
import { useUI } from "@/store/useUI";

export default function TasksPage() {
  const { state, setState, filtered } = useTaskFilters();
  const { canManage } = usePermissions();
  const openNewTask = useUI((s) => s.openNewTask);
  const [view, setView] = useState<"board" | "grouped" | "flat">("board");
  const [hideDone, setHideDone] = useState(false);
  const tasks = hideDone ? filtered.filter((t) => t.status !== "done") : filtered;

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle={
          view === "board"
            ? `Drag ${canManage ? "tasks" : "your own tasks"} between columns to change their status. On touch screens, press and hold a card, then drag.`
            : `${tasks.length} task${tasks.length === 1 ? "" : "s"}`
        }
        actions={
          <>
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "board", label: <><Columns3 size={14} /> Board</> },
                { value: "grouped", label: <><List size={14} /> List</> },
                { value: "flat", label: "Flat" },
              ]}
            />
            {view !== "board" && (
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="accent-[var(--accent)]" />
                Hide done
              </label>
            )}
            {canManage && (
              <Button variant="primary" className="hidden sm:inline-flex" onClick={() => openNewTask()}>
                <Plus size={16} /> New task
              </Button>
            )}
          </>
        }
      />
      <TaskFilterBar state={state} setState={setState} />
      {view === "board" ? <KanbanBoard tasks={filtered} /> : <TaskTable tasks={tasks} grouped={view === "grouped"} />}
    </>
  );
}
