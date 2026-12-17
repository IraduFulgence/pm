import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { DataSource, In } from 'typeorm';
import { Activity } from '../activities/entities/activity.entity.js';
import { createDemoData } from './demo-data.js';
import { Expense } from '../expenses/entities/expense.entity.js';
import { Milestone } from '../milestones/entities/milestone.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { Phase } from '../phases/entities/phase.entity.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { Risk } from '../risks/entities/risk.entity.js';
import { Sprint } from '../sprints/entities/sprint.entity.js';
import { Comment } from '../tasks/entities/comment.entity.js';
import { Subtask } from '../tasks/entities/subtask.entity.js';
import { Task } from '../tasks/entities/task.entity.js';
import { TimeEntry } from '../time/entities/time-entry.entity.js';
import { User } from '../users/entities/user.entity.js';

export const DEMO_PASSWORD = 'password123';

/** Adds the demo organizations next to whatever is in the database. Returns false if they are already there. */
export async function seedDemo(db: DataSource): Promise<boolean> {
  const demo = createDemoData();
  const emails = demo.members.map((m) => m.email);
  if (await db.manager.existsBy(User, { email: In(emails) })) return false;

  // Every short demo id gets one real id, wherever it is used
  const ids = new Map<string, string>();
  const real = (id: string) => {
    if (!ids.has(id)) ids.set(id, randomUUID());
    return ids.get(id)!;
  };
  const withRealIds = <T extends object>(row: T): T =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        (key === 'id' || key.endsWith('Id')) && typeof value === 'string'
          ? real(value)
          : value,
      ]),
    ) as T;

  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const orgOf = new Map(demo.projects.map((p) => [p.id, p.orgId]));
  const nextTaskNumber = (orgId: string) =>
    1 +
    Math.max(
      0,
      ...demo.tasks
        .filter((t) => orgOf.get(t.projectId) === orgId)
        .map((t) => t.number),
    );

  await db.transaction(async (em) => {
    const insert = (entity: new () => object, rows: object[]) =>
      em.insert(entity, rows.map(withRealIds));

    await insert(
      Organization,
      demo.organizations.map((o) => ({
        ...o,
        nextTaskNumber: nextTaskNumber(o.id),
      })),
    );
    await insert(
      User,
      demo.members.map((m) => ({ ...m, password })),
    );
    await insert(
      Project,
      demo.projects.map(({ memberIds: _, ...p }) => p),
    );
    await insert(
      ProjectMember,
      demo.projects.flatMap((p) =>
        [...new Set([p.ownerId, ...p.memberIds])].map((userId) => ({
          projectId: p.id,
          userId,
        })),
      ),
    );
    await insert(Milestone, demo.milestones);
    await insert(Sprint, demo.sprints);
    await insert(Phase, demo.phases);
    await insert(
      Task,
      demo.tasks.map(({ subtasks: _s, comments: _c, ...t }) => t),
    );
    await insert(
      Subtask,
      demo.tasks.flatMap((t) =>
        t.subtasks.map((s, i) => ({
          ...s,
          taskId: t.id,
          createdAt: new Date(Date.parse(t.createdAt) + i),
        })),
      ),
    );
    await insert(
      Comment,
      demo.tasks.flatMap((t) =>
        t.comments.map((c) => ({ ...c, taskId: t.id })),
      ),
    );
    await insert(TimeEntry, demo.timeEntries);
    await insert(Expense, demo.expenses);
    await insert(Risk, demo.risks);
    await insert(Activity, demo.activities);
  });
  return true;
}
