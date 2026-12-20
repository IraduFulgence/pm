import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { Organization } from '../../organizations/entities/organization.entity.js';
import { Role } from '../enums/role.enum.js';

/** Personal settings the frontend keeps per user, such as theme and dashboard layout. */
export interface Preferences {
  theme?: 'light' | 'dark' | 'system';
  dashboardWidgets?: string[];
  hiddenWidgets?: string[];
  /** The daily email with open and overdue tasks; on unless turned off */
  emailReminders?: boolean;
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Null for super admins, who belong to the platform. */
  @Column({ type: 'uuid', nullable: true })
  @Index()
  orgId: string | null;

  @ManyToOne(() => Organization, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'orgId' })
  organization: Relation<Organization> | null;

  @Column({ type: 'varchar', length: 100 })
  @Index({ unique: true })
  email: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  // unique when given; not everyone has one on file
  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index({ unique: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 100, select: false })
  password: string;

  @Column({ type: 'enum', enum: Role, default: Role.STAFF })
  role: Role;

  /** Job title */
  @Column({ type: 'varchar', length: 100, default: '' })
  title: string;

  /** Avatar color */
  @Column({ type: 'varchar', length: 7, default: '#6366f1' })
  color: string;

  /** Weekly capacity */
  @Column({ type: 'int', default: 40 })
  capacityHours: number;

  @Column({ type: 'jsonb', default: {} })
  preferences: Preferences;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  /** Sessions started before this end, after a reset or a manager setting the password */
  @Column({ type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;

  /** The day the last daily reminder went out, so nobody gets two */
  @Column({ type: 'date', nullable: true, select: false })
  lastReminderOn: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
