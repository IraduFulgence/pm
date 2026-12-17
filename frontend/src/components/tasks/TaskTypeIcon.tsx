import { BookOpen, Bug, SquareCheck } from "lucide-react";
import type { TaskType } from "@/lib/types";
import { TASK_TYPES } from "@/lib/methodology";

const ICONS = { story: BookOpen, task: SquareCheck, bug: Bug };
const COLORS = { story: "text-emerald-600 dark:text-emerald-400", task: "text-sky-600 dark:text-sky-400", bug: "text-rose-600 dark:text-rose-400" };

export function TaskTypeIcon({ type, size = 14 }: { type: TaskType; size?: number }) {
  const Icon = ICONS[type];
  const label = TASK_TYPES.find((t) => t.id === type)!.label;
  return (
    <span title={label} className={`shrink-0 ${COLORS[type]}`}>
      <Icon size={size} aria-label={label} />
    </span>
  );
}
