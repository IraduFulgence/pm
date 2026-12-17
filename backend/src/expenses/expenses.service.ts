import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import type { AuthUser } from '../common/auth-user.js';
import type { CreateExpenseDto } from './dto/expense.dto.js';
import { Expense } from './entities/expense.entity.js';

@Injectable()
export class ExpensesService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
  ) {}

  async findAll(user: AuthUser, projectId?: string) {
    return this.db.manager.find(Expense, {
      where: await this.access.inProjects(user, projectId),
      order: { date: 'DESC' },
    });
  }

  async create(user: AuthUser, dto: CreateExpenseDto) {
    await this.access.managedProject(user, dto.projectId);
    return this.db.manager.save(this.db.manager.create(Expense, dto));
  }

  async remove(user: AuthUser, id: string) {
    const expense = await this.db.manager.findOneBy(Expense, { id });
    if (!expense) throw new NotFoundException('Expense not found');
    await this.access.managedProject(user, expense.projectId);
    await this.db.manager.delete(Expense, { id });
  }
}
