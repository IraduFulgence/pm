import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthUser } from '../common/auth-user.js';
import { RemindersService } from './reminders.service.js';

const digest = (text: string) => createHash('sha256').update(text).digest();

@Controller('reminders')
export class RemindersController {
  constructor(
    private readonly reminders: RemindersService,
    private readonly config: ConfigService,
  ) {}

  /** For an outside scheduler: `Authorization: Bearer <CRON_SECRET>`. Off without CRON_SECRET. */
  @Post('run')
  @HttpCode(HttpStatus.OK)
  run(@Headers('authorization') authorization = '') {
    const secret = this.config.get<string>('CRON_SECRET');
    if (!secret) throw new NotFoundException();
    if (!timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) {
      throw new UnauthorizedException();
    }
    return this.reminders.sendDaily();
  }

  /** Today's reminder for the signed-in person, right now. */
  @Post('me')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  sendMine(@CurrentUser() user: AuthUser) {
    return this.reminders.sendNow(user.userId);
  }
}
