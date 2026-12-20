import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import { isAdmin, isManager, type AuthUser } from '../common/auth-user.js';
import { assertDateOrder, defined } from '../common/utils.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { PLANS, atLimit } from '../organizations/plans.js';
import { Phase } from '../phases/entities/phase.entity.js';
import { User } from '../users/entities/user.entity.js';
import type { CreateProjectDto, UpdateProjectDto } from './dto/project.dto.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';
import { standardPhases, usesPhases } from './methodology.js';

/** A project with its team as a plain list of ids. Budget and deletion requests are for managers only. */
export function toProject(project: Project, viewer: AuthUser) {
  const { members, budget, ...rest } = project;
  return {
    ...rest,
    memberIds: members.map((m) => m.userId),
    ...(isManager(viewer)
      ? { budget }
      : {
          budget: null,
          deletionRequestedAt: null,
          deletionRequestedById: null,
          deletionReason: '',
        }),
  };
}

@Injectable()
export class ProjectsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
  ) {}

  async findAll(user: AuthUser) {
    return (await this.access.projects(user)).map((p) => toProject(p, user));
  }

  async findOne(user: AuthUser, id: string) {
    return toProject(await this.access.project(user, id), user);
  }

  async create(user: AuthUser, dto: CreateProjectDto) {
    const orgId = this.access.orgId(user);
    const { memberIds = [], ...data } = dto;
    assertDateOrder(data.startDate, data.dueDate);
    if (!isAdmin(user) && data.ownerId !== user.userId) {
      throw new ForbiddenException(
        'You manage the projects you create; only admins choose someone else',
      );
    }
    const id = await this.db.transaction(async (em) => {
      await this.assertProjectAllowed(em, orgId);
      await this.assertOwner(em, orgId, data.ownerId);
      const project = await em.save(
        em.create(Project, {
          ...data,
          orgId,
          key: data.key ?? keyFrom(data.name),
        }),
      );
      await this.setTeam(em, project, memberIds);
      if (usesPhases(project.methodology)) await this.addPhases(em, project);
      await this.activities.log(
        em,
        user,
        project.id,
        `created project “${project.name}”`,
      );
      return project.id;
    });
    return this.findOne(user, id);
  }

  async update(user: AuthUser, id: string, dto: UpdateProjectDto) {
    const { memberIds, ...changes } = defined(dto);
    await this.db.transaction(async (em) => {
      await this.access.managedProject(user, id, em);
      await this.access.lockProject(em, id);
      const before = await this.access.managedProject(user, id, em);
      const next = { ...before, ...changes };
      assertDateOrder(next.startDate, next.dueDate);
      if (next.ownerId !== before.ownerId) {
        if (!isAdmin(user)) {
          throw new ForbiddenException(
            'Only admins choose the project manager',
          );
        }
        await this.assertOwner(em, before.orgId, next.ownerId);
      }
      if (Object.keys(changes).length)
        await em.update(Project, { id }, changes);
      if (memberIds || next.ownerId !== before.ownerId) {
        await this.setTeam(
          em,
          next,
          memberIds ?? before.members.map((m) => m.userId),
        );
      }
      // A project that switches to phases starts from the standard set
      if (
        usesPhases(next.methodology) &&
        !(await em.existsBy(Phase, { projectId: id }))
      ) {
        await this.addPhases(em, next);
      }
    });
    return this.findOne(user, id);
  }

  /** Deletes the project with its tasks, sprints, phases, hours, expenses and risks. */
  async remove(user: AuthUser, id: string) {
    await this.access.managedProject(user, id);
    await this.db.manager.delete(Project, { id });
  }

  /** A project manager asks for the project to be deleted. Nothing happens until an admin deletes it. */
  async requestDeletion(user: AuthUser, id: string, reason = '') {
    await this.db.transaction(async (em) => {
      await this.access.managedProject(user, id, em);
      await this.access.lockProject(em, id);
      const project = await this.access.managedProject(user, id, em);
      if (project.deletionRequestedAt) {
        throw new ConflictException('Deletion was already requested');
      }
      await em.update(
        Project,
        { id },
        {
          deletionRequestedAt: new Date(),
          deletionRequestedById: user.userId,
          deletionReason: reason,
        },
      );
      await this.activities.log(
        em,
        user,
        id,
        `asked to delete project “${project.name}”`,
      );
    });
    return this.findOne(user, id);
  }

  /** The project stays: an admin declines the request, or the project manager withdraws it. */
  async cancelDeletion(user: AuthUser, id: string) {
    await this.db.transaction(async (em) => {
      await this.access.managedProject(user, id, em);
      await this.access.lockProject(em, id);
      const project = await this.access.managedProject(user, id, em);
      if (!project.deletionRequestedAt) {
        throw new ConflictException('Nobody asked to delete this project');
      }
      await em.update(
        Project,
        { id },
        {
          deletionRequestedAt: null,
          deletionRequestedById: null,
          deletionReason: '',
        },
      );
      await this.activities.log(
        em,
        user,
        id,
        `${isAdmin(user) ? 'declined' : 'withdrew'} the request to delete project “${project.name}”`,
      );
    });
    return this.findOne(user, id);
  }

  private async assertProjectAllowed(em: EntityManager, orgId: string) {
    // Locked, so two projects created at once can't both be the last one allowed
    const org = await em.findOneOrFail(Organization, {
      where: { id: orgId },
      lock: { mode: 'pessimistic_write' },
    });
    const { label, projects } = PLANS[org.plan];
    if (atLimit(await em.countBy(Project, { orgId }), projects)) {
      throw new ConflictException(
        `The ${label} plan allows ${projects} projects. Upgrade it to add more.`,
      );
    }
  }

  private async assertOwner(em: EntityManager, orgId: string, ownerId: string) {
    const owner = await em.findOneBy(User, { id: ownerId, orgId });
    if (!owner || !isManager(owner)) {
      throw new BadRequestException(
        'The project manager must be an admin or project manager of this organization',
      );
    }
  }

  /** Replaces the team. The project manager is always on it. */
  private async setTeam(
    em: EntityManager,
    project: Pick<Project, 'id' | 'orgId' | 'ownerId'>,
    memberIds: string[],
  ) {
    const ids = [...new Set([project.ownerId, ...memberIds])];
    const found = await em.countBy(User, { id: In(ids), orgId: project.orgId });
    if (found !== ids.length) {
      throw new BadRequestException(
        'Everyone on the team must be a member of this organization',
      );
    }
    await em.delete(ProjectMember, { projectId: project.id });
    await em.insert(
      ProjectMember,
      ids.map((userId) => ({ projectId: project.id, userId })),
    );
  }

  private async addPhases(
    em: EntityManager,
    { id, startDate, dueDate }: Pick<Project, 'id' | 'startDate' | 'dueDate'>,
  ) {
    await em.insert(Phase, standardPhases(id, startDate, dueDate));
  }
}

const keyFrom = (name: string) =>
  name
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 4) || 'PRJ';
