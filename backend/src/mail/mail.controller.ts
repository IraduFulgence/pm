import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ADMINS, type AuthUser } from '../common/auth-user.js';
import { User } from '../users/entities/user.entity.js';
import { MailService } from './mail.service.js';
import { testEmail } from './templates.js';

@Controller('mail')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MailController {
  constructor(
    private readonly mail: MailService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** Sends a test email to the admin, to check the server's email settings. */
  @Post('test')
  @Roles(...ADMINS)
  @HttpCode(HttpStatus.OK)
  async test(@CurrentUser() user: AuthUser) {
    if (!this.mail.enabled) {
      throw new ServiceUnavailableException(
        "Email isn't set up on the server. Set BREVO_API_KEY, RESEND_API_KEY or SMTP_HOST, and MAIL_FROM.",
      );
    }
    const me = await this.users.findOneByOrFail({ id: user.userId });
    const sent = await this.mail.send(
      testEmail({
        to: { email: me.email, name: me.name },
        provider: this.mail.providerLabel,
        appUrl: this.mail.appUrl,
      }),
    );
    if (!sent) {
      throw new ServiceUnavailableException(
        `${this.mail.providerLabel} didn't accept the email. The server log says why.`,
      );
    }
    return { to: me.email, provider: this.mail.providerLabel };
  }
}
