import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AccessService } from '../access/access.service.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ADMINS, type AuthUser } from '../common/auth-user.js';
import { Role } from '../users/enums/role.enum.js';
import {
  CreateOrganizationDto,
  UpdateOrganizationDto,
  UpdateSettingsDto,
} from './dto/organization.dto.js';
import { OrganizationsService } from './organizations.service.js';

@Controller('organizations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrganizationsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
    private readonly access: AccessService,
  ) {}

  @Get()
  @Roles(Role.SUPER_ADMIN)
  findAll() {
    return this.organizationsService.findAll();
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrganizationDto) {
    return this.organizationsService.create(dto, user);
  }

  // The organization this request works in; any member can read it
  @Get('current')
  current(@CurrentUser() user: AuthUser) {
    return this.organizationsService.findOne(this.access.orgId(user));
  }

  @Patch('current')
  @Roles(...ADMINS)
  updateCurrent(@CurrentUser() user: AuthUser, @Body() dto: UpdateSettingsDto) {
    return this.organizationsService.update(this.access.orgId(user), dto);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.organizationsService.findOne(id);
  }

  // Name, plan, suspend and reactivate
  @Patch(':id')
  @Roles(Role.SUPER_ADMIN)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrganizationDto,
  ) {
    return this.organizationsService.update(id, dto);
  }
}
