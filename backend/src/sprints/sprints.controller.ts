import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { MANAGERS, type AuthUser } from '../common/auth-user.js';
import { ProjectQueryDto } from '../common/project-query.dto.js';
import {
  CompleteSprintDto,
  CreateSprintDto,
  UpdateSprintDto,
} from './dto/sprint.dto.js';
import { SprintsService } from './sprints.service.js';

@Controller('sprints')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SprintsController {
  constructor(private readonly sprintsService: SprintsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ProjectQueryDto) {
    return this.sprintsService.findAll(user, query.projectId);
  }

  @Post()
  @Roles(...MANAGERS)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSprintDto) {
    return this.sprintsService.create(user, dto);
  }

  @Patch(':id')
  @Roles(...MANAGERS)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSprintDto,
  ) {
    return this.sprintsService.update(user, id, dto);
  }

  @Post(':id/start')
  @Roles(...MANAGERS)
  @HttpCode(HttpStatus.OK)
  start(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.sprintsService.start(user, id);
  }

  @Post(':id/complete')
  @Roles(...MANAGERS)
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteSprintDto,
  ) {
    return this.sprintsService.complete(user, id, dto.moveTo);
  }

  @Delete(':id')
  @Roles(...MANAGERS)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sprintsService.remove(user, id);
  }
}
