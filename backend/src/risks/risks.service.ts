import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import type { AuthUser } from '../common/auth-user.js';
import { defined } from '../common/utils.js';
import { User } from '../users/entities/user.entity.js';
import type { CreateRiskDto, UpdateRiskDto } from './dto/risk.dto.js';
import { Risk } from './entities/risk.entity.js';

@Injectable()
export class RisksService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
  ) {}

  async findAll(user: AuthUser, projectId?: string) {
    return this.db.manager.find(Risk, {
      where: await this.access.inProjects(user, projectId),
      order: { createdAt: 'DESC' },
    });
  }

  async create(user: AuthUser, dto: CreateRiskDto) {
    await this.access.managedProject(user, dto.projectId);
    await this.assertOwner(user, dto.ownerId);
    return this.db.transaction(async (em) => {
      const { id } = await em.save(em.create(Risk, dto));
      await this.activities.log(
        em,
        user,
        dto.projectId,
        `logged ${dto.kind} “${dto.title}”`,
      );
      return em.findOneByOrFail(Risk, { id });
    });
  }

  async update(user: AuthUser, id: string, dto: UpdateRiskDto) {
    const risk = await this.managed(user, id);
    await this.assertOwner(user, dto.ownerId);
    return this.db.manager.save(Risk, { ...risk, ...defined(dto) });
  }

  async remove(user: AuthUser, id: string) {
    await this.managed(user, id);
    await this.db.manager.delete(Risk, { id });
  }

  private async managed(user: AuthUser, id: string) {
    const risk = await this.db.manager.findOneBy(Risk, { id });
    if (!risk) throw new NotFoundException('Risk not found');
    await this.access.managedProject(user, risk.projectId);
    return risk;
  }

  private async assertOwner(user: AuthUser, ownerId?: string | null) {
    if (!ownerId) return;
    const orgId = this.access.orgId(user);
    if (!(await this.db.manager.existsBy(User, { id: ownerId, orgId }))) {
      throw new BadRequestException(
        'The owner must be a member of this organization',
      );
    }
  }
}
