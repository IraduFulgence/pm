import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { SPRINT_STATUSES, type SprintStatus } from '../../common/enums.js';
import { Project } from '../../projects/entities/project.entity.js';

/** Scrum: a fixed period of work. The index below allows one active sprint per project. */
@Entity('sprints')
@Index('one_active_sprint', ['projectId'], {
  unique: true,
  where: `"status" = 'active'`,
})
export class Sprint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Relation<Project>;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 500, default: '' })
  goal: string;

  @Column('date')
  startDate: string;

  @Column('date')
  endDate: string;

  @Column({ type: 'enum', enum: SPRINT_STATUSES, default: 'planned' })
  status: SprintStatus;

  // Recorded on completion, because unfinished tasks then move on
  @Column({ type: 'int', default: 0 })
  committedPoints: number;

  @Column({ type: 'int', default: 0 })
  completedPoints: number;
}
