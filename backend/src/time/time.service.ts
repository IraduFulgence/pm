import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Between, DataSource, EntityManager } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import { isManager, type AuthUser } from '../common/auth-user.js';
import { day } from '../common/utils.js';
import { Project } from '../projects/entities/project.entity.js';
import { Task } from '../tasks/entities/task.entity.js';
import { User } from '../users/entities/user.entity.js';
import type { CreateTimeEntryDto, ListTimeEntriesDto } from './dto/time.dto.js';
import { TimeEntry } from './entities/time-entry.entity.js';
import { Timer } from './entities/timer.entity.js';

const HOUR_MS = 60 * 60 * 1000;
const SHORTEST_ENTRY = 0.05; // hours

@Injectable()
export class TimeService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
  ) {}

  async findAll(user: AuthUser, query: ListTimeEntriesDto) {
    const { projectId, memberId, from, to } = query;
    return this.db.manager.find(TimeEntry, {
      where: {
        task: await this.access.inProjects(user, projectId),
        ...(memberId ? { memberId } : {}),
        ...(from || to
          ? { date: Between(from ?? '0001-01-01', to ?? '9999-12-31') }
          : {}),
      },
      order: { date: 'DESC', id: 'ASC' },
    });
  }

  async create(user: AuthUser, dto: CreateTimeEntryDto) {
    const memberId = dto.memberId ?? user.userId;
    const { task, project } = await this.access.workableTask(user, dto.taskId);
    if (memberId !== user.userId) {
      if (!isManager(user)) {
        throw new ForbiddenException('You can only log your own time');
      }
      const { orgId } = project;
      if (!(await this.db.manager.existsBy(User, { id: memberId, orgId }))) {
        throw new BadRequestException(
          'That person is not in this organization',
        );
      }
    }
    return this.db.transaction((em) =>
      this.log(em, user, task, project, { ...dto, memberId }),
    );
  }

  async remove(user: AuthUser, id: string) {
    const entry = await this.db.manager.findOneBy(TimeEntry, { id });
    if (!entry) throw new NotFoundException('Time entry not found');
    await this.access.task(user, entry.taskId);
    if (!isManager(user) && entry.memberId !== user.userId) {
      throw new ForbiddenException('You can only delete your own time');
    }
    await this.db.manager.delete(TimeEntry, { id });
  }

  // ---------- timer ----------

  async timer(user: AuthUser) {
    const timer = await this.db.manager.findOneBy(Timer, {
      userId: user.userId,
    });
    return { timer };
  }

  /** Starts a timer. One that is already running is stopped and logged first. */
  async start(user: AuthUser, taskId: string) {
    await this.access.workableTask(user, taskId);
    await this.db.transaction(async (em) => {
      await this.finish(em, user);
      await em.insert(Timer, {
        userId: user.userId,
        taskId,
        startedAt: new Date(),
      });
    });
    return this.timer(user);
  }

  /** Stops the timer and logs the time. The entry is null if none was running. */
  async stop(user: AuthUser, date?: string) {
    const entry = await this.db.transaction((em) =>
      this.finish(em, user, date),
    );
    return { entry };
  }

  private async finish(em: EntityManager, user: AuthUser, date = day()) {
    const { userId } = user;
    // Locked, so stopping twice at once logs the time once
    const timer = await em.findOne(Timer, {
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!timer) return null;
    await em.delete(Timer, { userId });
    // The work was done, so it counts even if the task was reassigned meanwhile
    const task = await em.findOneByOrFail(Task, { id: timer.taskId });
    const project = await em.findOneByOrFail(Project, { id: task.projectId });
    const elapsed = (Date.now() - timer.startedAt.getTime()) / HOUR_MS;
    const hours = Math.max(SHORTEST_ENTRY, Math.round(elapsed * 100) / 100);
    return this.log(em, user, task, project, {
      memberId: userId,
      date,
      hours,
      note: 'Timer',
    });
  }

  private async log(
    em: EntityManager,
    user: AuthUser,
    task: Task,
    project: Project,
    data: Pick<TimeEntry, 'memberId' | 'date' | 'hours'> &
      Partial<Pick<TimeEntry, 'note' | 'billable'>>,
  ) {
    const { memberId, date, hours, note, billable } = data;
    const { id } = await em.save(
      em.create(TimeEntry, {
        taskId: task.id,
        memberId,
        date,
        hours,
        note,
        billable,
      }),
    );
    await this.activities.log(
      em,
      user,
      project.id,
      `logged ${hours}h on ${project.key}-${task.number} “${task.title}”`,
    );
    return em.findOneByOrFail(TimeEntry, { id });
  }
}
