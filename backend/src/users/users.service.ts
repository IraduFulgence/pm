import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { EntityManager, Repository, type FindOptionsWhere } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import { MailService } from '../mail/mail.service.js';
import { credentialsEmail, type CredentialsReason } from '../mail/templates.js';
import { isAdmin, isManager, type AuthUser } from '../common/auth-user.js';
import { defined } from '../common/utils.js';
import { Organization } from '../organizations/entities/organization.entity.js';
import { PLANS, atLimit } from '../organizations/plans.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { Project } from '../projects/entities/project.entity.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type {
  ChangePasswordDto,
  ResetPasswordDto,
  UpdateMeDto,
  UpdateUserDto,
} from './dto/update-user.dto.js';
import { User } from './entities/user.entity.js';
import { Role } from './enums/role.enum.js';

type NewUser = Omit<CreateUserDto, 'projectIds' | 'sendEmail'> & {
  orgId: string | null;
};

const HASH_ROUNDS = 10;

/** A user without the password hash. Contact details only go to managers and the person themselves. */
export function toUser(user: User, viewer: AuthUser) {
  const { id, orgId, name, role, title, color, capacityHours } = user;
  const basic = { id, orgId, name, role, title, color, capacityHours };
  if (!isManager(viewer) && viewer.userId !== id) return basic;
  const { email, phone, isActive, createdAt } = user;
  return { ...basic, email, phone, isActive, createdAt };
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly access: AccessService,
    private readonly mail: MailService,
  ) {}

  // ---------- for sign-in ----------

  async findByEmail(email: string): Promise<User | null> {
    return this.byEmail(this.userRepository.manager, email).getOne();
  }

  async findByEmailWithPassword(email: string): Promise<User | null> {
    return this.byEmail(this.userRepository.manager, email)
      .addSelect('user.password')
      .leftJoinAndSelect('user.organization', 'organization')
      .getOne();
  }

  /** The user behind a token, with their organization. */
  async findForSession(id: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id },
      relations: { organization: true },
    });
  }

  async organizationExists(id: string): Promise<boolean> {
    return this.userRepository.manager.existsBy(Organization, { id });
  }

  // ---------- members ----------

  /** The organization's members, or everyone for a super admin who hasn't opened one. */
  async findAll(user: AuthUser, role?: Role) {
    const where: FindOptionsWhere<User> = {
      ...(user.orgId ? { orgId: user.orgId } : {}),
      ...(role ? { role } : {}),
    };
    const users = await this.userRepository.find({
      where,
      order: { createdAt: 'ASC', name: 'ASC' },
    });
    return users.map((u) => toUser(u, user));
  }

  async findOne(user: AuthUser, id: string) {
    return toUser(await this.load(user, id), user);
  }

  async me(user: AuthUser) {
    const me = await this.userRepository.findOneByOrFail({ id: user.userId });
    return { ...toUser(me, user), preferences: me.preferences };
  }

  async create(user: AuthUser, dto: CreateUserDto) {
    const isPlatform = user.role === Role.SUPER_ADMIN && !user.orgId;
    const { projectIds = [], sendEmail = true, ...data } = dto;
    const role = dto.role ?? Role.STAFF;
    if (!isAdmin(user) && role !== Role.STAFF) {
      throw new ForbiddenException(
        'Project managers can only create staff accounts',
      );
    }
    if (isPlatform && role !== Role.SUPER_ADMIN) {
      throw new BadRequestException(
        'Open an organization (X-Org-Id) to add its members',
      );
    }
    if (!isPlatform && role === Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Super admins belong to the platform, not to an organization',
      );
    }
    const created = await this.userRepository.manager.transaction(
      async (em) => {
        const added = await this.insert(em, {
          ...data,
          role,
          orgId: user.orgId,
        });
        for (const projectId of projectIds) {
          await this.access.managedProject(user, projectId, em);
          await em.insert(ProjectMember, { projectId, userId: added.user.id });
        }
        return added;
      },
    );
    const emailed = sendEmail
      ? await this.emailCredentials(
          created.user,
          dto.password ?? created.temporaryPassword!,
          'new',
          user.userId,
        )
      : null;
    return { ...created, user: toUser(created.user, user), emailed };
  }

  /** Emails someone their login details. False when the email couldn't be sent. */
  async emailCredentials(
    to: User,
    password: string,
    reason: CredentialsReason,
    byId: string,
  ): Promise<boolean> {
    const em = this.userRepository.manager;
    const [by, org] = await Promise.all([
      em.findOneBy(User, { id: byId }),
      to.orgId ? em.findOneBy(Organization, { id: to.orgId }) : null,
    ]);
    return this.mail.send(
      credentialsEmail({
        to: { email: to.email, name: to.name },
        password,
        reason,
        organization: org?.name ?? null,
        by: by?.name ?? 'An administrator',
        appUrl: this.mail.appUrl,
      }),
    );
  }

  /** Adds a user inside a transaction, within the organization's plan. Not for controllers: it checks no permissions. */
  async insert(em: EntityManager, data: NewUser) {
    if (data.orgId) await this.assertSeat(em, data.orgId);
    await this.assertEmailFree(em, data.email);
    const temporaryPassword = data.password ? undefined : newPassword();
    const password = await bcrypt.hash(
      data.password ?? temporaryPassword!,
      HASH_ROUNDS,
    );
    const { id } = await em.save(em.create(User, { ...data, password }));
    return { user: await em.findOneByOrFail(User, { id }), temporaryPassword };
  }

  async update(user: AuthUser, id: string, dto: UpdateUserDto) {
    const target = await this.load(user, id);
    const changes = defined(dto) as Partial<UpdateUserDto> & {
      role?: Role;
      isActive?: boolean;
      email?: string;
    };
    const self = id === user.userId;
    if (self && changes.role && changes.role !== target.role) {
      throw new ForbiddenException("You can't change your own role");
    }
    if (self && changes.isActive === false) {
      throw new ForbiddenException("You can't deactivate yourself");
    }
    if (
      changes.role &&
      (changes.role === Role.SUPER_ADMIN) !== (target.orgId === null)
    ) {
      throw new BadRequestException(
        "A super admin can't belong to an organization",
      );
    }
    if (changes.role === Role.STAFF) await this.assertManagesNothing(id);
    if (changes.email) {
      await this.assertEmailFree(
        this.userRepository.manager,
        changes.email,
        id,
      );
    }
    if (Object.keys(changes).length) {
      await this.userRepository.update({ id }, changes);
    }
    return this.findOne(user, id);
  }

  async updateMe(user: AuthUser, dto: UpdateMeDto) {
    const { preferences, ...changes } = defined(dto) as Partial<UpdateMeDto> & {
      preferences?: Partial<User['preferences']>;
    };
    const me = await this.userRepository.findOneByOrFail({ id: user.userId });
    await this.userRepository.save({
      ...me,
      ...changes,
      preferences: { ...me.preferences, ...defined(preferences ?? {}) },
    });
    return this.me(user);
  }

  async remove(user: AuthUser, id: string) {
    if (id === user.userId) {
      throw new ForbiddenException("You can't remove yourself");
    }
    await this.load(user, id);
    await this.assertManagesNothing(id);
    // Their tasks become unassigned; comments and hours stay without a name
    await this.userRepository.delete({ id });
  }

  // ---------- passwords ----------

  async changePassword(user: AuthUser, dto: ChangePasswordDto) {
    const me = await this.findByEmailWithPassword(user.email);
    if (!me || !(await bcrypt.compare(dto.currentPassword, me.password))) {
      throw new BadRequestException('The current password is wrong');
    }
    await this.setPassword(me.id, dto.newPassword);
  }

  /**
   * A manager sends a member new login details with a temporary password, or
   * sets the password they chose. Admins do this for their organization,
   * project managers for staff on their projects. Their sessions end.
   */
  async resetPassword(user: AuthUser, id: string, dto: ResetPasswordDto = {}) {
    if (id === user.userId) {
      throw new ForbiddenException('Change your own password in Settings');
    }
    const target = await this.load(user, id);
    if (!isAdmin(user)) await this.assertLeadsStaff(user, target);
    const temporaryPassword = dto.password ? undefined : newPassword();
    const password = dto.password ?? temporaryPassword!;
    await this.setPassword(id, password, { endSessions: true });
    const emailed =
      dto.sendEmail === false
        ? null
        : await this.emailCredentials(
            target,
            password,
            dto.password ? 'set' : 'reset',
            user.userId,
          );
    return { temporaryPassword, emailed };
  }

  /** With `endSessions`, sign-ins from before stop working. */
  async setPassword(
    id: string,
    password: string,
    { endSessions = false, em = this.userRepository.manager } = {},
  ) {
    await em.update(
      User,
      { id },
      {
        password: await bcrypt.hash(password, HASH_ROUNDS),
        ...(endSessions && { passwordChangedAt: new Date() }),
      },
    );
  }

  // ---------- checks ----------

  /** A user the viewer may see. Other organizations' people don't exist for them. */
  private async load(user: AuthUser, id: string): Promise<User> {
    const target = await this.userRepository.findOneBy({
      id,
      ...(user.orgId ? { orgId: user.orgId } : {}),
    });
    if (!target) throw new NotFoundException('User not found');
    return target;
  }

  private byEmail(em: EntityManager, email: string) {
    return em
      .createQueryBuilder(User, 'user')
      .where('LOWER(user.email) = :email', { email: email.toLowerCase() });
  }

  private async assertEmailFree(
    em: EntityManager,
    email: string,
    exceptId?: string,
  ) {
    const existing = await this.byEmail(em, email).getOne();
    if (existing && existing.id !== exceptId) {
      throw new ConflictException('This email already has an account');
    }
  }

  private async assertSeat(em: EntityManager, orgId: string) {
    // Locked, so two people added at once can't both take the last seat
    const org = await em.findOneOrFail(Organization, {
      where: { id: orgId },
      lock: { mode: 'pessimistic_write' },
    });
    const { label, seats } = PLANS[org.plan];
    if (atLimit(await em.countBy(User, { orgId }), seats)) {
      throw new ConflictException(
        `The ${label} plan allows ${seats} members. Upgrade it to add more.`,
      );
    }
  }

  /** Project managers look after the staff on projects they are on. */
  private async assertLeadsStaff(user: AuthUser, target: User) {
    const onProject = (who: string) =>
      `(p."ownerId" = ${who} OR EXISTS (SELECT 1 FROM project_members m WHERE m."projectId" = p.id AND m."userId" = ${who}))`;
    const shared: unknown[] = await this.userRepository.query(
      `SELECT 1 FROM projects p WHERE p."orgId" = $1 AND ${onProject('$2')} AND ${onProject('$3')} LIMIT 1`,
      [user.orgId, user.userId, target.id],
    );
    if (target.role !== Role.STAFF || !shared.length) {
      throw new ForbiddenException(
        'Project managers can only do this for staff on their projects',
      );
    }
  }

  private async assertManagesNothing(id: string) {
    const projects = await this.userRepository.manager.findBy(Project, {
      ownerId: id,
    });
    if (projects.length) {
      const names = projects.map((p) => p.name).join(', ');
      throw new ConflictException(
        `Choose another project manager first for: ${names}`,
      );
    }
  }
}

const newPassword = () => randomBytes(9).toString('base64url');
