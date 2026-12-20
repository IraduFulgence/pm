import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, IsNull, MoreThan } from 'typeorm';
import { MailService } from '../mail/mail.service.js';
import { passwordResetEmail } from '../mail/templates.js';
import { PasswordReset } from './entities/password-reset.entity.js';

const RESET_MINUTES = 60;
/** Reset emails one person can ask for in a quarter of an hour */
const RESETS_PER_QUARTER = 3;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const canSignIn = (user: User) =>
  user.role === Role.SUPER_ADMIN || user.organization?.status === 'active';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mail: MailService,
    private readonly db: DataSource,
  ) {}

  async validateUser(email: string, password: string): Promise<User> {
    const user = await this.usersService.findByEmailWithPassword(email);
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    if (!user.isActive) throw new UnauthorizedException('User is disabled');
    if (!canSignIn(user)) {
      throw new ForbiddenException('Your organization is suspended');
    }
    return user;
  }

  /** Emails a link to choose a new password. Does nothing, quietly, for unknown or blocked accounts. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.usersService.findByEmailWithPassword(email);
    if (!user?.isActive || !canSignIn(user)) return;
    const repo = this.db.getRepository(PasswordReset);
    const recent = await repo.countBy({
      userId: user.id,
      createdAt: MoreThan(new Date(Date.now() - 15 * 60_000)),
    });
    if (recent >= RESETS_PER_QUARTER) return;
    const token = randomBytes(32).toString('base64url');
    await repo.insert({
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
    });
    await this.mail.send(
      passwordResetEmail({
        to: { email: user.email, name: user.name },
        link: `${this.mail.appUrl}/reset-password?token=${token}`,
        minutes: RESET_MINUTES,
      }),
    );
  }

  /** Sets the password from a reset link. The link then stops working, and so do old sign-ins. */
  async resetPassword(token: string, password: string): Promise<void> {
    await this.db.transaction(async (em) => {
      const reset = await em.findOne(PasswordReset, {
        where: { tokenHash: hashToken(token), usedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reset || reset.expiresAt < new Date()) {
        throw new BadRequestException(
          'This link has expired or was already used. Ask for a new one.',
        );
      }
      const user = await em.findOneBy(User, { id: reset.userId });
      if (!user?.isActive) {
        throw new BadRequestException('This account is disabled');
      }
      await this.usersService.setPassword(user.id, password, {
        endSessions: true,
        em,
      });
      // Every other link sent to this person stops working too
      await em.update(
        PasswordReset,
        { userId: user.id, usedAt: IsNull() },
        { usedAt: new Date() },
      );
    });
  }

  async login(user: User) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      pwc: user.passwordChangedAt?.getTime() ?? 0,
    };
    return {
      accessToken: await this.jwtService.signAsync(payload),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        orgId: user.orgId,
      },
    };
  }
}
