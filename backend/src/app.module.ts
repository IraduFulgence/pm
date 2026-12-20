import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { resolve } from 'node:path';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { HealthModule } from './health/health.module.js';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseErrorFilter } from './common/database-error.filter.js';
import { AccessModule } from './access/access.module.js';
import { ActivitiesModule } from './activities/activities.module.js';
import { ExpensesModule } from './expenses/expenses.module.js';
import { MilestonesModule } from './milestones/milestones.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { PhasesModule } from './phases/phases.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { RisksModule } from './risks/risks.module.js';
import { SprintsModule } from './sprints/sprints.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { TimeModule } from './time/time.module.js';
import { WorkspaceModule } from './workspace/workspace.module.js';
import { MailModule } from './mail/mail.module.js';
import { RemindersModule } from './reminders/reminders.module.js';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        resolve(process.cwd(), '../.env.local'),
        resolve(process.cwd(), '.env'),
      ],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        return {
          type: 'postgres' as const,
          ...(databaseUrl
            ? { url: databaseUrl }
            : {
                host: config.get<string>('DB_HOST', 'localhost'),
                port: config.get<number>('DB_PORT', 5432),
                username: config.get<string>('DB_USERNAME', 'pm_user'),
                password: config.get<string>('DB_PASSWORD', 'Myhandle12'),
                database: config.get<string>('DB_NAME', 'pm_db'),
              }),
          autoLoadEntities: true,
          synchronize: true,
          logging: ['error', 'warn'],
        };
      },
    }),
    HealthModule,
    UsersModule,
    AuthModule,
    AccessModule,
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
    WorkspaceModule,
    MailModule,
    RemindersModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      // Checks every request body and query against its DTO, and drops unknown fields
      provide: APP_PIPE,
      useValue: new ValidationPipe({ whitelist: true, transform: true }),
    },
    { provide: APP_FILTER, useClass: DatabaseErrorFilter },
  ],
})
export class AppModule {}
