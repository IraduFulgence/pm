import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import {
  RISK_KINDS,
  RISK_LEVELS,
  RISK_STATUSES,
  type RiskKind,
  type RiskLevel,
  type RiskStatus,
} from '../../common/enums.js';
import { Project } from '../../projects/entities/project.entity.js';
import { User } from '../../users/entities/user.entity.js';

@Entity('risks')
export class Risk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Relation<Project>;

  @Column({ type: 'enum', enum: RISK_KINDS, default: 'risk' })
  kind: RiskKind;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'enum', enum: RISK_LEVELS, default: 'medium' })
  probability: RiskLevel;

  @Column({ type: 'enum', enum: RISK_LEVELS, default: 'medium' })
  impact: RiskLevel;

  @Column({ type: 'enum', enum: RISK_STATUSES, default: 'open' })
  status: RiskStatus;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'ownerId' })
  owner: Relation<User> | null;

  @Column({ type: 'text', default: '' })
  mitigation: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
