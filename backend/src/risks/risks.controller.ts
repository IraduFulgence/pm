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
import { CreateRiskDto, UpdateRiskDto } from './dto/risk.dto.js';
import { RisksService } from './risks.service.js';

@Controller('risks')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...MANAGERS) // staff don't see these
export class RisksController {
  constructor(private readonly risksService: RisksService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ProjectQueryDto) {
    return this.risksService.findAll(user, query.projectId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRiskDto) {
    return this.risksService.create(user, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRiskDto,
  ) {
    return this.risksService.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.risksService.remove(user, id);
  }
}
