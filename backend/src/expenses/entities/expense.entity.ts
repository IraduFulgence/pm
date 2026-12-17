import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
} from '../../common/enums.js';
import { numeric } from '../../common/utils.js';
import { Project } from '../../projects/entities/project.entity.js';

@Entity('expenses')
export class Expense {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Relation<Project>;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'enum', enum: EXPENSE_CATEGORIES, default: 'Other' })
  category: ExpenseCategory;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numeric })
  amount: number;

  @Column('date')
  date: string;
}
