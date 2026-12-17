import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { numeric } from '../../common/utils.js';
import { Task } from '../../tasks/entities/task.entity.js';
import { User } from '../../users/entities/user.entity.js';

@Entity('time_entries')
export class TimeEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  taskId: string;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'taskId' })
  task: Relation<Task>;

  /** Null once the person was removed; the hours still count */
  @Column({ type: 'uuid', nullable: true })
  @Index()
  memberId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'memberId' })
  member: Relation<User> | null;

  @Column('date')
  date: string;

  @Column({ type: 'numeric', precision: 8, scale: 2, transformer: numeric })
  hours: number;

  @Column({ type: 'varchar', length: 500, default: '' })
  note: string;

  @Column({ type: 'boolean', default: true })
  billable: boolean;
}
