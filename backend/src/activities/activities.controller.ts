import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthUser } from '../common/auth-user.js';
import { ActivitiesService } from './activities.service.js';
import { ListActivitiesDto } from './dto/list-activities.dto.js';

@Controller('activities')
@UseGuards(JwtAuthGuard)
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListActivitiesDto) {
    return this.activitiesService.findAll(user, query);
  }
}
