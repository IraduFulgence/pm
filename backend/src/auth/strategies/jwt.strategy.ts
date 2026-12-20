import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser } from '../../common/auth-user.js';
import { Role } from '../../users/enums/role.enum.js';
import { UsersService } from '../../users/users.service.js';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  /** Issued at, in seconds */
  iat?: number;
  /** When the password was last reset at sign-in (ms; 0 for never). Older tokens lack it. */
  pwc?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      passReqToCallback: true,
    });
  }

  /**
   * The result becomes req.user. The account is read on every request, so a
   * removed user, a new role or a suspended organization takes effect at once.
   */
  async validate(request: Request, payload: JwtPayload): Promise<AuthUser> {
    const user = await this.usersService.findForSession(payload.sub);
    if (!user?.isActive) throw new UnauthorizedException();
    // Signed in before the password was reset or set by a manager
    const changed = user.passwordChangedAt?.getTime() ?? 0;
    const stale =
      payload.pwc === undefined
        ? (payload.iat ?? 0) < Math.floor(changed / 1000)
        : payload.pwc !== changed;
    if (stale) {
      throw new UnauthorizedException(
        'Your password was changed. Sign in again.',
      );
    }

    const isSuperAdmin = user.role === Role.SUPER_ADMIN;
    if (!isSuperAdmin && user.organization?.status !== 'active') {
      throw new ForbiddenException('Your organization is suspended');
    }
    return {
      userId: user.id,
      email: user.email,
      role: user.role,
      orgId: isSuperAdmin ? await this.openedOrganization(request) : user.orgId,
    };
  }

  private async openedOrganization(request: Request): Promise<string | null> {
    const id = request.header('x-org-id');
    if (!id) return null;
    if (!isUUID(id) || !(await this.usersService.organizationExists(id))) {
      throw new BadRequestException('X-Org-Id is not an organization');
    }
    return id;
  }
}
