import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, Not } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import type { AuthUser } from '../common/auth-user.js';
import {
  addDays,
  assertDateOrder,
  day,
  daysBetween,
  defined,
} from '../common/utils.js';
import { Task } from '../tasks/entities/task.entity.js';
import type { CreateSprintDto, UpdateSprintDto } from './dto/sprint.dto.js';
import { Sprint } from './entities/sprint.entity.js';

@Injectable()
export class SprintsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
  ) {}

  async findAll(user: AuthUser, projectId?: string) {
    return this.db.manager.find(Sprint, {
      where: await this.access.inProjects(user, projectId),
      order: { startDate: 'ASC' },
    });
  }

  async create(user: AuthUser, dto: CreateSprintDto) {
    await this.access.managedProject(user, dto.projectId);
    assertDateOrder(dto.startDate, dto.endDate);
    const { id } = await this.db.manager.save(
      this.db.manager.create(Sprint, dto),
    );
    return this.db.manager.findOneByOrFail(Sprint, { id });
  }

  async update(user: AuthUser, id: string, dto: UpdateSprintDto) {
    return this.change(user, id, async (em, sprint) => {
      if (sprint.status === 'completed') {
        throw new ConflictException(`${sprint.name} is already completed`);
      }
      const next = { ...sprint, ...defined(dto) };
      assertDateOrder(next.startDate, next.endDate);
      await em.save(Sprint, next);
    });
  }

  /** Only a sprint that hasn't started can go; its tasks return to the backlog. */
  async remove(user: AuthUser, id: string) {
    await this.change(user, id, async (em, sprint) => {
      if (sprint.status !== 'planned') {
        throw new ConflictException('Only a planned sprint can be deleted');
      }
      await em.delete(Sprint, { id });
    });
  }

  async start(user: AuthUser, id: string) {
    return this.change(user, id, async (em, sprint) => {
      const { projectId, name } = sprint;
      if (sprint.status !== 'planned') {
        throw new ConflictException(`${name} has already started`);
      }
      const active = await em.findOneBy(Sprint, {
        projectId,
        status: 'active',
      });
      if (active) {
        throw new ConflictException(`Complete ${active.name} first`);
      }
      if (!(await em.existsBy(Task, { sprintId: id }))) {
        throw new ConflictException('Plan at least one task first');
      }
      // Started ahead of plan: begin today and keep the length
      const early = Math.max(0, daysBetween(day(), sprint.startDate));
      await em.update(
        Sprint,
        { id },
        {
          status: 'active',
          startDate: addDays(sprint.startDate, -early),
          endDate: addDays(sprint.endDate, -early),
        },
      );
      await this.activities.log(em, user, projectId, `started ${name}`);
    });
  }

  /** Records the result and moves unfinished tasks to another sprint or the backlog. */
  async complete(user: AuthUser, id: string, moveTo: string | null = null) {
    return this.change(user, id, async (em, sprint) => {
      const { projectId, name } = sprint;
      if (sprint.status !== 'active') {
        throw new ConflictException(`${name} is not active`);
      }
      if (
        moveTo &&
        !(await em.existsBy(Sprint, {
          id: moveTo,
          projectId,
          status: 'planned',
        }))
      ) {
        throw new BadRequestException(
          'Unfinished tasks can only move to a planned sprint of this project',
        );
      }
      const tasks = await em.findBy(Task, { sprintId: id });
      const completedPoints = points(tasks.filter((t) => t.status === 'done'));
      await em.update(
        Sprint,
        { id },
        {
          status: 'completed',
          committedPoints: points(tasks),
          completedPoints,
        },
      );
      await em.update(
        Task,
        { sprintId: id, status: Not('done') },
        { sprintId: moveTo },
      );
      await this.activities.log(
        em,
        user,
        projectId,
        `completed ${name} with ${completedPoints} points`,
      );
    });
  }

  /** Runs a change on a sprint the user manages, one at a time per project. */
  private async change(
    user: AuthUser,
    id: string,
    apply: (em: EntityManager, sprint: Sprint) => Promise<void>,
  ): Promise<Sprint | null> {
    return this.db.transaction(async (em) => {
      const found = await em.findOneBy(Sprint, { id });
      if (!found) throw new NotFoundException('Sprint not found');
      await this.access.managedProject(user, found.projectId, em);
      await this.access.lockProject(em, found.projectId);
      const sprint = await em.findOneBy(Sprint, { id });
      if (!sprint) throw new NotFoundException('Sprint not found');
      await apply(em, sprint);
      return em.findOneBy(Sprint, { id });
    });
  }
}

const points = (tasks: Task[]) =>
  tasks.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
