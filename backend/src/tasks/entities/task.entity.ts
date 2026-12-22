import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import {
  PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  type Priority,
  type TaskStatus,
  type TaskType,
} from '../../common/enums.js';
import { numeric } from '../../common/utils.js';
import { Milestone } from '../../milestones/entities/milestone.entity.js';
import { Phase } from '../../phases/entities/phase.entity.js';
import { Project } from '../../projects/entities/project.entity.js';
import { Sprint } from '../../sprints/entities/sprint.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { Attachment } from './attachment.entity.js';
import { Comment } from './comment.entity.js';
import { Subtask } from './subtask.entity.js';

@Entity('tasks')
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Counts up within the organization; shown with the project key, as in WEB-12 */
  @Column('int')
  number: number;

  @Column('uuid')
  @Index()
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Relation<Project>;

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'enum', enum: TASK_TYPES, default: 'task' })
  type: TaskType;

  @Column({ type: 'enum', enum: TASK_STATUSES, default: 'todo' })
  status: TaskStatus;

  @Column({ type: 'enum', enum: PRIORITIES, default: 'medium' })
  priority: Priority;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigneeId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigneeId' })
  assignee: Relation<User> | null;

  @Column({ type: 'date', nullable: true })
  startDate: string | null;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  @Column({
    type: 'numeric',
    precision: 8,
    scale: 2,
    default: 0,
    transformer: numeric,
  })
  estimateHours: number;

  @Column({ type: 'smallint', nullable: true })
  storyPoints: number | null;

  @Column({ type: 'text', array: true, default: [] })
  labels: string[];

  @Column({ type: 'uuid', nullable: true })
  milestoneId: string | null;

  @ManyToOne(() => Milestone, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'milestoneId' })
  milestone: Relation<Milestone> | null;

  /** Null = product backlog */
  @Column({ type: 'uuid', nullable: true })
  @Index()
  sprintId: string | null;

  @ManyToOne(() => Sprint, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'sprintId' })
  sprint: Relation<Sprint> | null;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  phaseId: string | null;

  @ManyToOne(() => Phase, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'phaseId' })
  phase: Relation<Phase> | null;

  /** Position within its column; new places are found between two neighbors */
  @Column({ type: 'double precision', default: 1000 })
  order: number;

  /** Who checks the work before it is done; the last one stays after the review */
  @Column({ type: 'uuid', nullable: true })
  @Index()
  reviewerId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewerId' })
  reviewer: Relation<User> | null;

  /** Set while the task waits in Review */
  @Column({ type: 'timestamptz', nullable: true })
  reviewRequestedAt: Date | null;

  @OneToMany(() => Attachment, (attachment) => attachment.task)
  attachments: Relation<Attachment>[];

  @OneToMany(() => Subtask, (subtask) => subtask.task)
  subtasks: Relation<Subtask>[];

  @OneToMany(() => Comment, (comment) => comment.task)
  comments: Relation<Comment>[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;
}
