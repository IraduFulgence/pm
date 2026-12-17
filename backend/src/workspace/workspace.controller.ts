import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ADMINS, type AuthUser } from '../common/auth-user.js';
import { WorkspaceService } from './workspace.service.js';

@Controller('workspace')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @Get()
  load(@CurrentUser() user: AuthUser) {
    return this.workspaceService.load(user);
  }

  // "Start empty" in the settings
  @Delete('projects')
  @Roles(...ADMINS)
  @HttpCode(HttpStatus.NO_CONTENT)
  clear(@CurrentUser() user: AuthUser) {
    return this.workspaceService.clear(user);
  }
}
