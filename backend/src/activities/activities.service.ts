import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import type { AuthUser } from '../common/auth-user.js';
import type { ListActivitiesDto } from './dto/list-activities.dto.js';
import { Activity } from './entities/activity.entity.js';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Activity)
    private readonly activities: Repository<Activity>,
    private readonly access: AccessService,
  ) {}

  async findAll(user: AuthUser, { projectId, limit = 200 }: ListActivitiesDto) {
    return this.activities.find({
      where: await this.access.inProjects(user, projectId),
      order: { at: 'DESC' },
      take: limit,
    });
  }

  /** Records what someone did, in the same transaction as the change itself. */
  async log(
    em: EntityManager,
    user: AuthUser,
    projectId: string,
    message: string,
  ): Promise<void> {
    await em.insert(Activity, { projectId, memberId: user.userId, message });
  }
}
