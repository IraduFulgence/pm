import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import {
  ORG_STATUSES,
  PLAN_IDS,
  type OrgStatus,
  type PlanId,
} from '../../common/enums.js';

/** A customer renting a space on the platform. */
@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: PLAN_IDS, default: 'starter' })
  plan: PlanId;

  @Column({ type: 'enum', enum: ORG_STATUSES, default: 'active' })
  status: OrgStatus;

  @Column({ type: 'varchar', length: 3, default: 'EUR' })
  currency: string;

  /** 0 = Sunday, 1 = Monday */
  @Column({ type: 'smallint', default: 1 })
  weekStartsOn: 0 | 1;

  /** The number the next task gets, as in WEB-12. */
  @Column({ type: 'int', default: 1, select: false })
  nextTaskNumber: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
