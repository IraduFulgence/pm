import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { isAdmin, isManager, type AuthUser } from '../common/auth-user.js';
import { Project } from '../projects/entities/project.entity.js';
import { Task } from '../tasks/entities/task.entity.js';

/**
 * Decides which projects and tasks a user may see and change. Every module goes
 * through here, so this is what keeps organizations apart.
 *
 * - Admins see every project in their organization.
 * - Project managers and staff see the projects they are on.
 * - Admins and project managers change what they see; staff only their own tasks.
 *
 * Anything a user may not see answers 404, as if it didn't exist.
 */
@Injectable()
export class AccessService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** The organization this request works in. */
  orgId(user: AuthUser): string {
    if (!user.orgId) {
      throw new BadRequestException('Open an organization first (X-Org-Id)');
    }
    return user.orgId;
  }

  async projects(user: AuthUser): Promise<Project[]> {
    const projects = await this.db.manager.find(Project, {
      where: { orgId: this.orgId(user) },
      relations: { members: true },
      order: { createdAt: 'ASC', name: 'ASC' },
    });
    return projects.filter((p) => this.sees(user, p));
  }

  /** The visible projects' ids, or just `projectId` if that one is visible. */
  async projectIds(user: AuthUser, projectId?: string): Promise<string[]> {
    if (projectId) return [(await this.project(user, projectId)).id];
    return (await this.projects(user)).map((p) => p.id);
  }

  /** A filter for anything with a projectId, limited to what the user may see. */
  async inProjects(user: AuthUser, projectId?: string) {
    return { projectId: In(await this.projectIds(user, projectId)) };
  }

  async project(
    user: AuthUser,
    id: string,
    em: EntityManager = this.db.manager,
  ): Promise<Project> {
    const project = await em.findOne(Project, {
      where: { id, orgId: this.orgId(user) },
      relations: { members: true },
    });
    if (!project || !this.sees(user, project)) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }

  async managedProject(
    user: AuthUser,
    id: string,
    em?: EntityManager,
  ): Promise<Project> {
    const project = await this.project(user, id, em);
    if (!isManager(user)) {
      throw new ForbiddenException('Only project managers can do this');
    }
    return project;
  }

  async task(
    user: AuthUser,
    id: string,
    em: EntityManager = this.db.manager,
  ): Promise<{ task: Task; project: Project }> {
    const task = await em.findOneBy(Task, { id });
    if (!task) throw new NotFoundException('Task not found');
    try {
      return { task, project: await this.project(user, task.projectId, em) };
    } catch (error) {
      // Don't reveal that the task exists somewhere else
      if (error instanceof NotFoundException) {
        throw new NotFoundException('Task not found');
      }
      throw error;
    }
  }

  /** A task the user may move, comment on and log time to. */
  async workableTask(user: AuthUser, id: string, em?: EntityManager) {
    const found = await this.task(user, id, em);
    if (!isManager(user) && found.task.assigneeId !== user.userId) {
      throw new ForbiddenException('This task is not assigned to you');
    }
    return found;
  }

  /** Makes other changes to this project wait, so its rules are checked one change at a time. */
  async lockProject(em: EntityManager, id: string): Promise<void> {
    await em.findOne(Project, {
      select: { id: true },
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private sees(user: AuthUser, project: Project): boolean {
    return isAdmin(user) || isOnProject(user.userId, project);
  }
}

export const isOnProject = (userId: string, project: Project) =>
  project.ownerId === userId ||
  project.members.some((m) => m.userId === userId);
