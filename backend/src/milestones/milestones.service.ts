import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import type { AuthUser } from '../common/auth-user.js';
import { defined } from '../common/utils.js';
import type {
  CreateMilestoneDto,
  UpdateMilestoneDto,
} from './dto/milestone.dto.js';
import { Milestone } from './entities/milestone.entity.js';

@Injectable()
export class MilestonesService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
  ) {}

  async findAll(user: AuthUser, projectId?: string) {
    return this.db.manager.find(Milestone, {
      where: await this.access.inProjects(user, projectId),
      order: { dueDate: 'ASC' },
    });
  }

  async create(user: AuthUser, dto: CreateMilestoneDto) {
    await this.access.managedProject(user, dto.projectId);
    return this.db.transaction(async (em) => {
      const { id } = await em.save(em.create(Milestone, dto));
      await this.activities.log(
        em,
        user,
        dto.projectId,
        `added milestone “${dto.title}”`,
      );
      return em.findOneByOrFail(Milestone, { id });
    });
  }

  async update(user: AuthUser, id: string, dto: UpdateMilestoneDto) {
    const milestone = await this.managed(user, id);
    return this.db.manager.save(Milestone, { ...milestone, ...defined(dto) });
  }

  /** Its tasks stay, without a milestone. */
  async remove(user: AuthUser, id: string) {
    await this.managed(user, id);
    await this.db.manager.delete(Milestone, { id });
  }

  private async managed(user: AuthUser, id: string) {
    const milestone = await this.db.manager.findOneBy(Milestone, { id });
    if (!milestone) throw new NotFoundException('Milestone not found');
    await this.access.managedProject(user, milestone.projectId);
    return milestone;
  }
}
