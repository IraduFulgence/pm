import { Module } from '@nestjs/common';
import { ActivitiesModule } from '../activities/activities.module.js';
import { ExpensesModule } from '../expenses/expenses.module.js';
import { MilestonesModule } from '../milestones/milestones.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { PhasesModule } from '../phases/phases.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { RisksModule } from '../risks/risks.module.js';
import { SprintsModule } from '../sprints/sprints.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { TimeModule } from '../time/time.module.js';
import { UsersModule } from '../users/users.module.js';
import { WorkspaceController } from './workspace.controller.js';
import { WorkspaceService } from './workspace.service.js';

@Module({
  imports: [
    ActivitiesModule,
    ExpensesModule,
    MilestonesModule,
    OrganizationsModule,
    PhasesModule,
    ProjectsModule,
    RisksModule,
    SprintsModule,
    TasksModule,
    TimeModule,
    UsersModule,
  ],
  controllers: [WorkspaceController],
  providers: [WorkspaceService],
})
export class WorkspaceModule {}
