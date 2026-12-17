import type { Methodology, TaskStatus } from '../common/enums.js';
import { addDays, daysBetween } from '../common/utils.js';

/** Which tools each way of working uses. */
export const usesSprints = (m: Methodology) => m === 'scrum' || m === 'hybrid';
export const usesPhases = (m: Methodology) =>
  m === 'waterfall' || m === 'hybrid';

const PHASE_TEMPLATE = [
  ['Requirements', 'Approved requirements'],
  ['Design', 'Signed-off design'],
  ['Build', 'Working product'],
  ['Testing', 'Test report with no open blockers'],
  ['Launch', 'Live product and handover'],
] as const;

/** Standard phases spread evenly over the project's dates. */
export function standardPhases(projectId: string, start: string, end: string) {
  const n = PHASE_TEMPLATE.length;
  const days = Math.max(n, daysBetween(start, end) + 1);
  const at = (i: number) => Math.floor((days * i) / n);
  return PHASE_TEMPLATE.map(([name, deliverable], i) => ({
    projectId,
    name,
    deliverable,
    startDate: addDays(start, at(i)),
    dueDate: addDays(start, at(i + 1) - 1),
    order: i + 1,
  }));
}

interface PhaseState {
  id: string;
  name: string;
  order: number;
  approvedAt: Date | null;
}

/** The earliest phase that must be approved before this one can start, if any. */
export const blockingPhase = <T extends PhaseState>(phase: T, all: T[]) =>
  all
    .filter((p) => p.order < phase.order && !p.approvedAt)
    .sort((a, b) => a.order - b.order)[0];

export const isStarted = (status: TaskStatus) =>
  status !== 'backlog' && status !== 'todo';

interface TaskState {
  status: TaskStatus;
  phaseId: string | null;
}

/**
 * Why the phase rules forbid a change to a task, or null if they allow it.
 * `before` is null for a new task.
 */
export function phaseProblem(
  before: TaskState | null,
  next: TaskState,
  phases: PhaseState[],
): string | null {
  const phase = phases.find((p) => p.id === next.phaseId);
  if (!phase) return null;
  const moved = before?.phaseId !== next.phaseId;
  const statusChanged = before?.status !== next.status;
  if (
    phase.approvedAt &&
    (moved || (statusChanged && next.status !== 'done'))
  ) {
    return `“${phase.name}” is already approved. Reopen the phase to change its tasks.`;
  }
  const blocker = blockingPhase(phase, phases);
  if (blocker && isStarted(next.status) && (moved || statusChanged)) {
    return `“${phase.name}” can't start until “${blocker.name}” is approved.`;
  }
  return null;
}
