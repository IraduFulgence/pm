import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthUser } from '../common/auth-user.js';
import {
  CreateTimeEntryDto,
  ListTimeEntriesDto,
  StartTimerDto,
  StopTimerDto,
} from './dto/time.dto.js';
import { TimeService } from './time.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class TimeController {
  constructor(private readonly timeService: TimeService) {}

  @Get('time-entries')
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListTimeEntriesDto) {
    return this.timeService.findAll(user, query);
  }

  @Post('time-entries')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTimeEntryDto) {
    return this.timeService.create(user, dto);
  }

  @Delete('time-entries/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.timeService.remove(user, id);
  }

  @Get('timer')
  timer(@CurrentUser() user: AuthUser) {
    return this.timeService.timer(user);
  }

  @Post('timer/start')
  @HttpCode(HttpStatus.OK)
  start(@CurrentUser() user: AuthUser, @Body() dto: StartTimerDto) {
    return this.timeService.start(user, dto.taskId);
  }

  @Post('timer/stop')
  @HttpCode(HttpStatus.OK)
  stop(@CurrentUser() user: AuthUser, @Body() dto: StopTimerDto) {
    return this.timeService.stop(user, dto.date);
  }
}
