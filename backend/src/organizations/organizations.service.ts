import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../common/auth-user.js';
import { defined } from '../common/utils.js';
import { Project } from '../projects/entities/project.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import { UsersService } from '../users/users.service.js';
import type {
  CreateOrganizationDto,
  UpdateOrganizationDto,
  UpdateSettingsDto,
} from './dto/organization.dto.js';
import { Organization } from './entities/organization.entity.js';
import { storageUsed } from '../tasks/tasks.service.js';
import { PLANS } from './plans.js';

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly usersService: UsersService,
  ) {}

  async findAll() {
    const [organizations, members, projects, admins, storage] =
      await Promise.all([
        this.db.manager.find(Organization, { order: { name: 'ASC' } }),
        this.countPerOrganization(User),
        this.countPerOrganization(Project),
        this.db.manager.find(User, { where: { role: Role.ADMIN } }),
        this.storagePerOrganization(),
      ]);
    return organizations.map((o) => ({
      ...this.withUsage(
        o,
        members.get(o.id) ?? 0,
        projects.get(o.id) ?? 0,
        storage.get(o.id) ?? 0,
      ),
      admins: admins
        .filter((a) => a.orgId === o.id)
        .map(({ id, name, email }) => ({ id, name, email })),
    }));
  }

  /** One organization with its plan limits and how much of them it uses. */
  async findOne(id: string) {
    const organization = await this.db.manager.findOneBy(Organization, { id });
    if (!organization) throw new NotFoundException('Organization not found');
    const [members, projects, storage] = await Promise.all([
      this.db.manager.countBy(User, { orgId: id }),
      this.db.manager.countBy(Project, { orgId: id }),
      storageUsed(this.db.manager, id),
    ]);
    return this.withUsage(organization, members, projects, storage);
  }

  /** Creates the organization and its first admin, who gets a temporary password by email. */
  async create(dto: CreateOrganizationDto, by: AuthUser) {
    const { id, admin, temporaryPassword } = await this.db.transaction(
      async (em) => {
        const organization = await em.save(
          em.create(Organization, {
            name: dto.name,
            plan: dto.plan,
            currency: dto.currency,
          }),
        );
        const created = await this.usersService.insert(em, {
          orgId: organization.id,
          name: dto.adminName,
          email: dto.adminEmail,
          role: Role.ADMIN,
          title: 'Administrator',
        });
        return { id: organization.id, ...created, admin: created.user };
      },
    );
    const emailed = await this.usersService.emailCredentials(
      admin,
      temporaryPassword!,
      'new',
      by.userId,
    );
    return {
      organization: await this.findOne(id),
      admin,
      temporaryPassword,
      emailed,
    };
  }

  async update(id: string, dto: UpdateOrganizationDto | UpdateSettingsDto) {
    const changes = defined(dto);
    if (Object.keys(changes).length) {
      await this.db.manager.update(Organization, { id }, changes);
    }
    return this.findOne(id);
  }

  /** `storage` is in bytes */
  private withUsage(
    o: Organization,
    members: number,
    projects: number,
    storage: number,
  ) {
    return {
      ...o,
      limits: PLANS[o.plan],
      usage: { members, projects, storage },
    };
  }

  private async storagePerOrganization() {
    const rows = await this.db.manager.query<{ orgId: string; used: string }[]>(
      `SELECT p."orgId", SUM(a.size) AS used FROM attachments a
         JOIN tasks t ON t.id = a."taskId" JOIN projects p ON p.id = t."projectId"
        GROUP BY p."orgId"`,
    );
    return new Map(rows.map((r) => [r.orgId, Number(r.used)]));
  }

  private async countPerOrganization(entity: typeof User | typeof Project) {
    const rows = await this.db.manager
      .createQueryBuilder<User | Project>(entity, 'x')
      .select('x.orgId', 'orgId')
      .addSelect('COUNT(*)::int', 'count')
      .groupBy('x.orgId')
      .getRawMany<{ orgId: string; count: number }>();
    return new Map(rows.map((r) => [r.orgId, r.count]));
  }
}
