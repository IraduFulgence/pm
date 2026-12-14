"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { TaskFilterBar, useTaskFilters } from "@/components/tasks/TaskFilters";
import { TaskTable } from "@/components/tasks/TaskTable";
import { Button, PageHeader, Segmented } from "@/components/ui";
import { useUI } from "@/store/useUI";

export default function TasksPage() {
  const { state, setState, filtered } = useTaskFilters();
  const openNewTask = useUI((s) => s.openNewTask);
  const [view, setView] = useState<"grouped" | "flat">("grouped");
  const [hideDone, setHideDone] = useState(false);
  const tasks = hideDone ? filtered.filter((t) => t.status !== "done") : filtered;

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle={`${tasks.length} task${tasks.length === 1 ? "" : "s"}`}
        actions={
          <>
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "grouped", label: "By status" },
                { value: "flat", label: "Flat" },
              ]}
            />
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="accent-[var(--accent)]" />
              Hide done
            </label>
            <Button variant="primary" className="hidden sm:inline-flex" onClick={() => openNewTask()}>
              <Plus size={16} /> New task
            </Button>
          </>
        }
      />
      <TaskFilterBar state={state} setState={setState} />
      <TaskTable tasks={tasks} grouped={view === "grouped"} />
    </>
  );
}
