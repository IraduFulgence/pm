"use client";

import { Plus } from "lucide-react";
import { KanbanBoard } from "@/components/tasks/KanbanBoard";
import { TaskFilterBar, useTaskFilters } from "@/components/tasks/TaskFilters";
import { Button, PageHeader } from "@/components/ui";
import { useUI } from "@/store/useUI";

export default function BoardPage() {
  const { state, setState, filtered } = useTaskFilters();
  const openNewTask = useUI((s) => s.openNewTask);
  return (
    <>
      <PageHeader
        title="Board"
        subtitle="Drag cards between columns to move tasks. On touch screens, press and hold a card, then drag."
        actions={
          <Button variant="primary" className="hidden sm:inline-flex" onClick={() => openNewTask()}>
            <Plus size={16} /> New task
          </Button>
        }
      />
      <TaskFilterBar state={state} setState={setState} />
      <KanbanBoard tasks={filtered} />
    </>
  );
}
