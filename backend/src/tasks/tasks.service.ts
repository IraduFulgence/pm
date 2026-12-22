import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, ILike } from 'typeorm';
import { AccessService, isOnProject } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import { isManager, type AuthUser } from '../common/auth-user.js';
import { TASK_STATUS_LABELS } from '../common/enums.js';
import { assertDateOrder, defined } from '../common/utils.js';
import { MailService } from '../mail/mail.service.js';
import { reviewRequestEmail, reviewResultEmail } from '../mail/templates.js';
import { Milestone } from '../milestones/entities/milestone.entity.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { PLANS } from '../organizations/plans.js';
import { Phase } from '../phases/entities/phase.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import { phaseProblem, usesPhases } from '../projects/methodology.js';
import { Sprint } from '../sprints/entities/sprint.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import type {
  CreateCommentDto,
  CreateSubtaskDto,
  CreateTaskDto,
  ListTasksDto,
  MoveTaskDto,
  RequestReviewDto,
  UpdateSubtaskDto,
  UpdateTaskDto,
} from './dto/task.dto.js';
import { Attachment } from './entities/attachment.entity.js';
import { Comment } from './entities/comment.entity.js';
import { Subtask } from './entities/subtask.entity.js';
import { Task } from './entities/task.entity.js';

const ORDER_GAP = 1000;

const taskKey = (task: Task, project: Project) =>
  `${project.key}-${task.number} “${task.title}”`;

/** What an upload brings, as multer gives it */
export interface UploadedFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** Largest file, in bytes. Multer stops bigger ones before they reach the service. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 5;

/** No folders or control characters; what's left is what people see and download. */
const cleanFileName = (name: string) =>
  name
    .normalize('NFC')
    .replace(/./gsu, (c) =>
      c < ' ' || c === '\u007f' || c === '/' || c === '\\' ? '_' : c,
    )
    .trim()
    .slice(0, 200) || 'file';

@Injectable()
export class TasksService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
    private readonly mail: MailService,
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

  /** The task's assignee and managers split the work; each part can have its own assignee. */
  async addSubtask(user: AuthUser, taskId: string, dto: CreateSubtaskDto) {
    const { project } = await this.access.workableTask(user, taskId);
    const assigneeId = dto.assigneeId ?? null;
    assertOnTeam(assigneeId, project);
    await this.db.manager.insert(Subtask, {
      taskId,
      title: dto.title,
      assigneeId,
      dueDate: dto.dueDate ?? null,
    });
    return this.reload(taskId);
  }

  async updateSubtask(
    user: AuthUser,
    taskId: string,
    id: string,
    dto: UpdateSubtaskDto,
  ) {
    const changes = defined(dto);
    const subtask = await this.db.manager.findOneBy(Subtask, { id, taskId });
    const { project } = await this.access.task(user, taskId);
    if (!subtask) throw new NotFoundException('Subtask not found');
    // Whoever a part is assigned to may tick it off, even if the task isn't theirs
    const onlyTicking = Object.keys(changes).every((k) => k === 'done');
    if (!(onlyTicking && subtask.assigneeId === user.userId)) {
      await this.access.workableTask(user, taskId);
    }
    if (changes.assigneeId !== undefined) {
      assertOnTeam(changes.assigneeId, project);
    }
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

  /** Anyone who sees the task can comment, reply and attach files. */
  async addComment(
    user: AuthUser,
    taskId: string,
    dto: CreateCommentDto,
    files: UploadedFile[] = [],
  ) {
    const body = dto.body?.trim() ?? '';
    if (!body && !files.length) {
      throw new BadRequestException('Write something or attach a file');
    }
    await this.db.transaction(async (em) => {
      const { task, project } = await this.access.task(user, taskId, em);
      let parentId: string | null = null;
      if (dto.parentId) {
        const parent = await em.findOneBy(Comment, {
          id: dto.parentId,
          taskId,
        });
        if (!parent) throw new NotFoundException('Comment not found');
        parentId = parent.parentId ?? parent.id;
      }
      const { identifiers } = await em.insert(Comment, {
        taskId,
        authorId: user.userId,
        body,
        parentId,
      });
      await this.attach(em, user, project, taskId, files, identifiers[0]!.id);
      await this.activities.log(
        em,
        user,
        project.id,
        `${parentId ? 'replied on' : 'commented on'} ${taskKey(task, project)}`,
      );
    });
    return this.reload(taskId);
  }

  async editComment(user: AuthUser, taskId: string, id: string, body: string) {
    const comment = await this.comment(user, taskId, id);
    if (comment.authorId !== user.userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    await this.db.manager.update(
      Comment,
      { id },
      { body: body.trim(), editedAt: new Date() },
    );
    return this.reload(taskId);
  }

  /** Authors delete their comments, managers any. Replies and files go with it. */
  async removeComment(user: AuthUser, taskId: string, id: string) {
    const comment = await this.comment(user, taskId, id);
    if (comment.authorId !== user.userId && !isManager(user)) {
      throw new ForbiddenException('You can only delete your own comments');
    }
    await this.db.manager.delete(Comment, { id });
    return this.reload(taskId);
  }

  private async comment(user: AuthUser, taskId: string, id: string) {
    await this.access.task(user, taskId);
    const comment = await this.db.manager.findOneBy(Comment, { id, taskId });
    if (!comment) throw new NotFoundException('Comment not found');
    return comment;
  }

  // ---------- files ----------

  async addAttachments(user: AuthUser, taskId: string, files: UploadedFile[]) {
    if (!files.length) throw new BadRequestException('Choose a file to upload');
    await this.db.transaction(async (em) => {
      const { task, project } = await this.access.task(user, taskId, em);
      await this.attach(em, user, project, taskId, files, null);
      await this.activities.log(
        em,
        user,
        project.id,
        `attached ${files.length === 1 ? cleanFileName(files[0]!.originalname) : `${files.length} files`} to ${taskKey(task, project)}`,
      );
    });
    return this.reload(taskId);
  }

  /** The file with its bytes, for a download. */
  async attachment(user: AuthUser, taskId: string, id: string) {
    await this.access.task(user, taskId);
    const file = await this.db.manager.findOne(Attachment, {
      where: { id, taskId },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        size: true,
        data: true,
      },
    });
    if (!file) throw new NotFoundException('File not found');
    return file;
  }

  /** Uploaders delete their files, managers any. */
  async removeAttachment(user: AuthUser, taskId: string, id: string) {
    await this.access.task(user, taskId);
    const file = await this.db.manager.findOneBy(Attachment, { id, taskId });
    if (!file) throw new NotFoundException('File not found');
    if (file.uploadedById !== user.userId && !isManager(user)) {
      throw new ForbiddenException('You can only delete files you uploaded');
    }
    await this.db.manager.delete(Attachment, { id });
    return this.reload(taskId);
  }

  private async attach(
    em: EntityManager,
    user: AuthUser,
    project: Project,
    taskId: string,
    files: UploadedFile[],
    commentId: string | null,
  ) {
    if (!files.length) return;
    // One upload at a time per organization, so the storage limit holds
    const org = await em.findOne(Organization, {
      where: { id: project.orgId },
      lock: { mode: 'pessimistic_write' },
    });
    const limitMb = PLANS[org!.plan].storageMb;
    if (limitMb !== null) {
      const used = await storageUsed(em, project.orgId);
      const adding = files.reduce((total, f) => total + f.size, 0);
      if (used + adding > limitMb * 1024 * 1024) {
        throw new PayloadTooLargeException(
          `Your organization has used its ${limitMb} MB of file storage. Delete old files or upgrade the plan.`,
        );
      }
    }
    await em.insert(
      Attachment,
      files.map((f) => ({
        taskId,
        commentId,
        uploadedById: user.userId,
        fileName: cleanFileName(f.originalname),
        mimeType: (f.mimetype || 'application/octet-stream').slice(0, 150),
        size: f.size,
        data: f.buffer,
      })),
    );
  }

  // ---------- review ----------

  /**
   * Sends the task to Review with a reviewer, who then approves or asks for
   * changes. Staff have to go this way: they can't mark their tasks done.
   */
  async requestReview(user: AuthUser, id: string, dto: RequestReviewDto) {
    const sent = await this.db.transaction(async (em) => {
      const { task, project } = await this.access.workableTask(user, id, em);
      if (task.status === 'done') {
        throw new ConflictException('The task is already done');
      }
      const reviewer = await this.reviewer(em, project, task, dto.reviewerId);
      if (reviewer.id === user.userId) {
        throw new BadRequestException("You can't review your own work");
      }
      await this.change(em, user, id, {
        status: 'review',
        reviewerId: reviewer.id,
        reviewRequestedAt: new Date(),
      });
      const note = dto.note?.trim();
      if (note) {
        await em.insert(Comment, {
          taskId: id,
          authorId: user.userId,
          body: note,
        });
      }
      await this.activities.log(
        em,
        user,
        project.id,
        `asked ${reviewer.name} to review ${taskKey(task, project)}`,
      );
      return { task, project, reviewer, note };
    });
    const by = await this.db.manager.findOneBy(User, { id: user.userId });
    await this.mail.send(
      reviewRequestEmail({
        to: { email: sent.reviewer.email, name: sent.reviewer.name },
        by: by?.name ?? 'Someone',
        task: `${sent.project.key}-${sent.task.number}`,
        title: sent.task.title,
        project: sent.project.name,
        note: sent.note ?? '',
        link: this.taskLink(id),
      }),
    );
    return this.reload(id);
  }

  /** The reviewer, or a manager, approves: the task is done. */
  approve(user: AuthUser, id: string, note = '') {
    return this.decide(user, id, true, note);
  }

  /** The reviewer, or a manager, sends the task back to In progress with what to change. */
  requestChanges(user: AuthUser, id: string, note: string) {
    return this.decide(user, id, false, note);
  }

  private async decide(
    user: AuthUser,
    id: string,
    approved: boolean,
    note: string,
  ) {
    const decided = await this.db.transaction(async (em) => {
      const { task, project } = await this.access.task(user, id, em);
      if (task.status !== 'review') {
        throw new ConflictException("The task isn't waiting for review");
      }
      if (!isManager(user) && task.reviewerId !== user.userId) {
        throw new ForbiddenException(
          'Only the reviewer or a project manager can decide',
        );
      }
      await this.change(
        em,
        user,
        id,
        {
          status: approved ? 'done' : 'in_progress',
          reviewerId: task.reviewerId ?? user.userId,
        },
        { reviewing: true },
      );
      await em.insert(Comment, {
        taskId: id,
        authorId: user.userId,
        body: note.trim(),
        kind: approved ? 'approved' : 'changes_requested',
      });
      await this.activities.log(
        em,
        user,
        project.id,
        `${approved ? 'approved' : 'asked for changes to'} ${taskKey(task, project)}`,
      );
      return { task, project };
    });
    const { task, project } = decided;
    if (task.assigneeId && task.assigneeId !== user.userId) {
      const [assignee, by] = await Promise.all([
        this.db.manager.findOneBy(User, { id: task.assigneeId }),
        this.db.manager.findOneBy(User, { id: user.userId }),
      ]);
      if (assignee) {
        await this.mail.send(
          reviewResultEmail({
            to: { email: assignee.email, name: assignee.name },
            by: by?.name ?? 'Someone',
            approved,
            task: `${project.key}-${task.number}`,
            title: task.title,
            note: note.trim(),
            link: this.taskLink(id),
          }),
        );
      }
    }
    return this.reload(id);
  }

  /** Someone on the team or an admin of the organization, other than the assignee. */
  private async reviewer(
    em: EntityManager,
    project: Project,
    task: Task,
    id: string,
  ) {
    const reviewer = await em.findOneBy(User, {
      id,
      orgId: project.orgId,
      isActive: true,
    });
    if (
      !reviewer ||
      !(isOnProject(id, project) || reviewer.role === Role.ADMIN)
    ) {
      throw new BadRequestException(
        "The reviewer must be on the project's team",
      );
    }
    if (id === task.assigneeId) {
      throw new BadRequestException(
        'Choose someone other than the assignee to review',
      );
    }
    return reviewer;
  }

  private taskLink(id: string) {
    return `${this.mail.appUrl}/tasks?task=${id}`;
  }

  // ---------- rules ----------

  /** Applies a change after checking it against the project's rules. */
  private async change(
    em: EntityManager,
    user: AuthUser,
    id: string,
    changes: Partial<Task>,
    { reviewing = false } = {},
  ) {
    // A reviewer may decide on a task that isn't theirs
    const find = (u: AuthUser, taskId: string, manager: EntityManager) =>
      reviewing
        ? this.access.task(u, taskId, manager)
        : this.access.workableTask(u, taskId, manager);
    // Check access first, then lock and read again: the rules need the latest state
    const found = await find(user, id, em);
    await this.access.lockProject(em, found.project.id);
    const { task: before, project: source } = await find(user, id, em);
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

    // Staff finish through a review; admins and project managers decide themselves
    if (!reviewing && !isManager(user) && next.status !== before.status) {
      if (next.status === 'done') {
        throw new ForbiddenException(
          'Send the task for review: your reviewer marks it done',
        );
      }
      if (next.status === 'review' && !next.reviewerId) {
        throw new BadRequestException(
          'Choose a reviewer to send the task for review',
        );
      }
    }

    if (next.status !== before.status) {
      next.completedAt = next.status === 'done' ? new Date() : null;
      if (next.status !== 'review') next.reviewRequestedAt = null;
      else next.reviewRequestedAt ??= new Date();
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
      relations: { subtasks: true, comments: true, attachments: true },
      relationLoadStrategy: 'query',
      order: {
        order: 'ASC',
        number: 'ASC',
        subtasks: { createdAt: 'ASC' },
        comments: { createdAt: 'ASC' },
        attachments: { createdAt: 'ASC' },
      },
    });
  }
}

/** Bytes of files an organization keeps. */
export async function storageUsed(em: EntityManager, orgId: string) {
  const [row] = await em.query<{ used: string }[]>(
    `SELECT COALESCE(SUM(a.size), 0) AS used FROM attachments a
       JOIN tasks t ON t.id = a."taskId" JOIN projects p ON p.id = t."projectId"
      WHERE p."orgId" = $1`,
    [orgId],
  );
  return Number(row!.used);
}

const assertOnTeam = (userId: string | null, project: Project) => {
  if (userId && !isOnProject(userId, project)) {
    throw new BadRequestException("The assignee isn't on the project's team");
  }
};

const cleanLabels = (labels: string[]) => [
  ...new Set(labels.map((l) => l.trim().toLowerCase()).filter(Boolean)),
];
