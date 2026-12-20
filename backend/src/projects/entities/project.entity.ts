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
  METHODOLOGIES,
  PROJECT_STATUSES,
  type Methodology,
  type ProjectStatus,
  type TaskStatus,
} from '../../common/enums.js';
import { numeric } from '../../common/utils.js';
import { Organization } from '../../organizations/entities/organization.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { ProjectMember } from './project-member.entity.js';

@Entity('projects')
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  orgId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orgId' })
  organization: Relation<Organization>;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  /** Short code used in task ids, e.g. WEB */
  @Column({ type: 'varchar', length: 6 })
  key: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 7, default: '#6366f1' })
  color: string;

  @Column({ type: 'enum', enum: METHODOLOGIES, default: 'kanban' })
  methodology: Methodology;

  /** Kanban: most tasks allowed per column */
  @Column({ type: 'jsonb', default: {} })
  wipLimits: Partial<Record<TaskStatus, number>>;

  @Column({ type: 'enum', enum: PROJECT_STATUSES, default: 'planning' })
  status: ProjectStatus;

  @Column('date')
  startDate: string;

  @Column('date')
  dueDate: string;

  /** The project manager */
  @Column('uuid')
  @Index()
  ownerId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ownerId' })
  owner: Relation<User>;

  @OneToMany(() => ProjectMember, (member) => member.project)
  members: Relation<ProjectMember>[];

  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: numeric,
  })
  budget: number;

  // A project manager can only ask for deletion; an admin decides

  @Column({ type: 'timestamptz', nullable: true })
  deletionRequestedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  deletionRequestedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'deletionRequestedById' })
  deletionRequestedBy: Relation<User> | null;

  @Column({ type: 'varchar', length: 500, default: '' })
  deletionReason: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
