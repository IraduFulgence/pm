import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, ILike } from 'typeorm';
import { AccessService, isOnProject } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import { isManager, type AuthUser } from '../common/auth-user.js';
import { TASK_STATUS_LABELS } from '../common/enums.js';
import { assertDateOrder, defined } from '../common/utils.js';
import { Milestone } from '../milestones/entities/milestone.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { Phase } from '../phases/entities/phase.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { phaseProblem, usesPhases } from '../projects/methodology.js';
import { Sprint } from '../sprints/entities/sprint.entity.js';
import type {
  CreateTaskDto,
  ListTasksDto,
  MoveTaskDto,
  UpdateSubtaskDto,
  UpdateTaskDto,
} from './dto/task.dto.js';
import { Comment } from './entities/comment.entity.js';
import { Subtask } from './entities/subtask.entity.js';
import { Task } from './entities/task.entity.js';

const ORDER_GAP = 1000;

const taskKey = (task: Task, project: Project) =>
  `${project.key}-${task.number} “${task.title}”`;

@Injectable()
export class TasksService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
  ) {}

  async findAll(user: AuthUser, query: ListTasksDto): Promise<Task[]> {
    const { projectId, q, ...filters } = query;
    return this.load(this.db.manager, {
      ...defined(filters),
      ...(q ? { title: ILike(`%${q.replace(/[\\%_]/g, '\\$&')}%`) } : {}),
      ...(await this.access.inProjects(user, projectId)),
    });
  }

  async findOne(user: AuthUser, id: string): Promise<Task> {
    await this.access.task(user, id);
    return this.reload(id);
  }

  async create(user: AuthUser, dto: CreateTaskDto): Promise<Task> {
    const id = await this.db.transaction(async (em) => {
      const project = await this.access.managedProject(user, dto.projectId, em);
      await this.access.lockProject(em, project.id);
      const task = em.create(Task, {
        status: 'todo',
        assigneeId: null,
        milestoneId: null,
        sprintId: null,
        phaseId: null,
        ...defined(dto),
        labels: cleanLabels(dto.labels ?? []),
      });
      // A sprint has no backlog column
      if (task.sprintId && task.status === 'backlog') task.status = 'todo';
      await this.assertValid(em, project, null, task);
      task.number = await this.nextNumber(em, project.orgId);
      task.order = await this.lastPosition(em, task);
      task.completedAt = task.status === 'done' ? new Date() : null;
      await em.save(task);
      await this.activities.log(
        em,
        user,
        project.id,
        `created ${taskKey(task, project)}`,
      );
      return task.id;
    });
    return this.reload(id);
  }

  async update(user: AuthUser, id: string, dto: UpdateTaskDto): Promise<Task> {
    await this.db.transaction(async (em) => {
      const changes: Partial<Task> = defined(dto);
      if (
        !isManager(user) &&
        Object.keys(changes).some((k) => k !== 'status')
      ) {
        throw new ForbiddenException(
          'You can change the status of your tasks; the rest is up to the project manager',
        );
      }
      if (changes.labels) changes.labels = cleanLabels(changes.labels);
      await this.change(em, user, id, changes);
    });
    return this.reload(id);
  }

  /** Puts a task in a column, between two others. */
  async move(user: AuthUser, id: string, dto: MoveTaskDto): Promise<Task> {
    await this.db.transaction(async (em) => {
      const neighbor = async (taskId?: string | null) =>
        taskId ? (await this.access.task(user, taskId, em)).task.order : null;
      const prev = await neighbor(dto.prevId);
      const next = await neighbor(dto.nextId);
      let order = ORDER_GAP;
      if (prev !== null && next !== null) order = (prev + next) / 2;
      else if (prev !== null) order = prev + ORDER_GAP;
      else if (next !== null) order = next - ORDER_GAP;
      await this.change(em, user, id, { status: dto.status, order });
    });
    return this.reload(id);
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const { project } = await this.access.task(user, id);
    await this.access.managedProject(user, project.id);
    await this.db.manager.delete(Task, { id });
  }

  // ---------- subtasks and comments ----------

  async addSubtask(user: AuthUser, taskId: string, title: string) {
    await this.access.workableTask(user, taskId);
    await this.db.manager.insert(Subtask, { taskId, title });
    return this.reload(taskId);
  }

  async updateSubtask(
    user: AuthUser,
    taskId: string,
    id: string,
    dto: UpdateSubtaskDto,
  ) {
    await this.access.workableTask(user, taskId);
    await this.assertSubtask(taskId, id);
    const changes = defined(dto);
    if (Object.keys(changes).length) {
      await this.db.manager.update(Subtask, { id, taskId }, changes);
    }
    return this.reload(taskId);
  }

  async removeSubtask(user: AuthUser, taskId: string, id: string) {
    await this.access.workableTask(user, taskId);
    await this.assertSubtask(taskId, id);
    await this.db.manager.delete(Subtask, { id, taskId });
    return this.reload(taskId);
  }

  async addComment(user: AuthUser, taskId: string, body: string) {
    await this.db.transaction(async (em) => {
      const { task, project } = await this.access.workableTask(
        user,
        taskId,
        em,
      );
      await em.insert(Comment, { taskId, authorId: user.userId, body });
      await this.activities.log(
        em,
        user,
        project.id,
        `commented on ${taskKey(task, project)}`,
      );
    });
    return this.reload(taskId);
  }

  // ---------- rules ----------

  /** Applies a change after checking it against the project's rules. */
  private async change(
    em: EntityManager,
    user: AuthUser,
    id: string,
    changes: Partial<Task>,
  ) {
    // Check access first, then lock and read again: the rules need the latest state
    const found = await this.access.workableTask(user, id, em);
    await this.access.lockProject(em, found.project.id);
    const { task: before, project: source } = await this.access.workableTask(
      user,
      id,
      em,
    );
    const next: Task = { ...before, ...changes };
    let project = source;

    if (next.projectId !== before.projectId) {
      project = await this.access.managedProject(user, next.projectId, em);
      // What belongs to the old project stays there
      next.milestoneId = changes.milestoneId ?? null;
      next.sprintId = changes.sprintId ?? null;
      next.phaseId = changes.phaseId ?? null;
      if (
        changes.assigneeId === undefined &&
        next.assigneeId &&
        !isOnProject(next.assigneeId, project)
      ) {
        next.assigneeId = null;
      }
    }

    // A sprint has no backlog column: planning a task readies it, sending it back unplans it
    if (next.sprintId && next.status === 'backlog') {
      if (next.sprintId !== before.sprintId) next.status = 'todo';
      else if (isManager(user)) next.sprintId = null;
      else {
        throw new ForbiddenException(
          'Only a project manager can take a task out of the sprint',
        );
      }
    }

    await this.assertValid(em, project, before, next);

    if (next.status !== before.status) {
      next.completedAt = next.status === 'done' ? new Date() : null;
      await this.activities.log(
        em,
        user,
        project.id,
        `moved ${taskKey(next, project)} to ${TASK_STATUS_LABELS[next.status]}`,
      );
    }
    await em.save(Task, next);
  }

  /** Checks that a task fits its project: team, sprint, phase, milestone and dates. */
  private async assertValid(
    em: EntityManager,
    project: Project,
    before: Task | null,
    next: Task,
  ) {
    const projectId = project.id;
    const moved = before?.projectId !== projectId;
    const changed = (
      key: 'assigneeId' | 'milestoneId' | 'sprintId' | 'phaseId',
    ) => next[key] !== null && (moved || next[key] !== before?.[key]);

    assertDateOrder(next.startDate, next.dueDate);
    if (changed('assigneeId') && !isOnProject(next.assigneeId!, project)) {
      throw new BadRequestException("The assignee isn't on the project's team");
    }
    if (
      changed('milestoneId') &&
      !(await em.existsBy(Milestone, { id: next.milestoneId!, projectId }))
    ) {
      throw new BadRequestException('The milestone is not in this project');
    }
    if (changed('sprintId')) {
      const sprint = await em.findOneBy(Sprint, {
        id: next.sprintId!,
        projectId,
      });
      if (!sprint) {
        throw new BadRequestException('The sprint is not in this project');
      }
      if (sprint.status === 'completed') {
        throw new ConflictException(`${sprint.name} is already completed`);
      }
    }
    const phases = await em.findBy(Phase, { projectId });
    if (changed('phaseId') && !phases.some((p) => p.id === next.phaseId)) {
      throw new BadRequestException('The phase is not in this project');
    }
    if (usesPhases(project.methodology)) {
      const problem = phaseProblem(before, next, phases);
      if (problem) throw new ConflictException(problem);
    }
  }

  // ---------- helpers ----------

  private async nextNumber(em: EntityManager, orgId: string): Promise<number> {
    // One statement, so two new tasks never get the same number
    const result = await em
      .createQueryBuilder()
      .update(Organization)
      .set({ nextTaskNumber: () => '"nextTaskNumber" + 1' })
      .where('id = :orgId', { orgId })
      .returning('"nextTaskNumber"')
      .execute();
    const [row] = result.raw as { nextTaskNumber: number }[];
    return row.nextTaskNumber - 1;
  }

  private async lastPosition(em: EntityManager, task: Task): Promise<number> {
    const { projectId, status } = task;
    const last = await em.maximum(Task, 'order', { projectId, status });
    return (last ?? 0) + ORDER_GAP;
  }

  private async assertSubtask(taskId: string, id: string) {
    if (!(await this.db.manager.existsBy(Subtask, { id, taskId }))) {
      throw new NotFoundException('Subtask not found');
    }
  }

  private async reload(id: string): Promise<Task> {
    const [task] = await this.load(this.db.manager, { id });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  private load(
    em: EntityManager,
    where: NonNullable<Parameters<typeof em.find<Task>>[1]>['where'],
  ): Promise<Task[]> {
    return em.find(Task, {
      where,
      relations: { subtasks: true, comments: true },
      relationLoadStrategy: 'query',
      order: {
        order: 'ASC',
        number: 'ASC',
        subtasks: { createdAt: 'ASC' },
        comments: { createdAt: 'ASC' },
      },
    });
  }
}

const cleanLabels = (labels: string[]) => [
  ...new Set(labels.map((l) => l.trim().toLowerCase()).filter(Boolean)),
];
