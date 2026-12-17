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
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { MANAGERS, type AuthUser } from '../common/auth-user.js';
import { ProjectQueryDto } from '../common/project-query.dto.js';
import { CreateExpenseDto } from './dto/expense.dto.js';
import { ExpensesService } from './expenses.service.js';

@Controller('expenses')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...MANAGERS) // staff don't see these
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ProjectQueryDto) {
    return this.expensesService.findAll(user, query.projectId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateExpenseDto) {
    return this.expensesService.create(user, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.expensesService.remove(user, id);
  }
}
