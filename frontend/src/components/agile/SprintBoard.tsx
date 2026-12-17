"use client";

import { useState } from "react";
import { KanbanBoard } from "@/components/tasks/KanbanBoard";
import { Button, Empty, Progress } from "@/components/ui";
import { sizing } from "@/lib/methodology";
import type { Task } from "@/lib/types";
import { daysUntil, fmtDate, pct } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { CompleteSprintModal } from "./SprintModals";

/** The active sprint. `tasks` are the project's tasks after filtering. */
export function SprintBoard({ projectId, tasks, onPlan }: { projectId: string; tasks: Task[]; onPlan: () => void }) {
  const s = useStore();
  const { canManage } = usePermissions();
  const [completing, setCompleting] = useState(false);
  const sprint = s.sprints.find((x) => x.projectId === projectId && x.status === "active");

  if (!sprint)
    return (
      <Empty
        title="No sprint is running"
        hint={canManage ? "Pick tasks from the backlog, then start the sprint." : "Work appears here when the project manager starts a sprint."}
        action={
          <Button variant={canManage ? "primary" : "secondary"} onClick={onPlan}>
            {canManage ? "Plan a sprint" : "See the backlog"}
          </Button>
        }
      />
    );

  const all = s.tasks.filter((t) => t.sprintId === sprint.id);
  const { unit, of } = sizing(all);
  const total = all.reduce((a, t) => a + of(t), 0);
  const done = all.filter((t) => t.status === "done").reduce((a, t) => a + of(t), 0);
  const left = daysUntil(sprint.endDate) ?? 0;

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{sprint.name}</h2>
          {sprint.goal && <p className="text-sm">{sprint.goal}</p>}
          <p className="mt-0.5 text-xs text-muted">
            {fmtDate(sprint.startDate)} to {fmtDate(sprint.endDate)},{" "}
            <span className={left < 0 ? "font-medium text-rose-600 dark:text-rose-400" : undefined}>{left < 0 ? `${-left} days over` : left === 0 ? "ends today" : `${left} days left`}</span>
          </p>
        </div>
        <div className="w-full sm:w-48">
          <p className="mb-1 text-xs text-muted">
            <span className="font-medium text-fg">{done}</span> of {total} {unit} done
          </p>
          <Progress value={pct(done, total)} />
        </div>
        {canManage && <Button onClick={() => setCompleting(true)}>Complete sprint</Button>}
      </div>
      <KanbanBoard tasks={tasks.filter((t) => t.sprintId === sprint.id)} newTask={{ projectId, sprintId: sprint.id }} hideBacklog showProject={false} />
      {completing && <CompleteSprintModal sprint={sprint} onClose={() => setCompleting(false)} />}
    </>
  );
}
