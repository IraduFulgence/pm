import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import { ExpensesService } from '../expenses/expenses.service.js';
import { MilestonesService } from '../milestones/milestones.service.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { PhasesService } from '../phases/phases.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { RisksService } from '../risks/risks.service.js';
import { SprintsService } from '../sprints/sprints.service.js';
import { TasksService } from '../tasks/tasks.service.js';
import { TimeService } from '../time/time.service.js';
import { UsersService } from '../users/users.service.js';
import { isManager, type AuthUser } from '../common/auth-user.js';
import { Project } from '../projects/entities/project.entity.js';

@Injectable()
export class WorkspaceService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
    private readonly expenses: ExpensesService,
    private readonly milestones: MilestonesService,
    private readonly organizations: OrganizationsService,
    private readonly phases: PhasesService,
    private readonly projects: ProjectsService,
    private readonly risks: RisksService,
    private readonly sprints: SprintsService,
    private readonly tasks: TasksService,
    private readonly time: TimeService,
    private readonly users: UsersService,
  ) {}

  /**
   * Everything the frontend needs after sign-in, in one request: the open
   * organization and all its data this user may see.
   */
  async load(user: AuthUser) {
    const orgId = this.access.orgId(user);
    const manager = isManager(user);
    const [
      organization,
      me,
      members,
      projects,
      tasks,
      milestones,
      sprints,
      phases,
      timeEntries,
      expenses,
      risks,
      activities,
      { timer },
    ] = await Promise.all([
      this.organizations.findOne(orgId),
      this.users.me(user),
      this.users.findAll(user),
      this.projects.findAll(user),
      this.tasks.findAll(user, {}),
      this.milestones.findAll(user),
      this.sprints.findAll(user),
      this.phases.findAll(user),
      this.time.findAll(user, {}),
      manager ? this.expenses.findAll(user) : [],
      manager ? this.risks.findAll(user) : [],
      this.activities.findAll(user, {}),
      this.time.timer(user),
    ]);
    return {
      organization,
      me,
      members,
      projects,
      tasks,
      milestones,
      sprints,
      phases,
      timeEntries,
      expenses,
      risks,
      activities,
      timer,
    };
  }

  /** Deletes every project in the open organization with all its data. Members stay. */
  async clear(user: AuthUser) {
    await this.db.manager.delete(Project, { orgId: this.access.orgId(user) });
  }
}
