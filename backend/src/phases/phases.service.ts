import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, MoreThan, Not } from 'typeorm';
import { AccessService } from '../access/access.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import type { AuthUser } from '../common/auth-user.js';
import { assertDateOrder, defined } from '../common/utils.js';
import { blockingPhase, isStarted } from '../projects/methodology.js';
import { Task } from '../tasks/entities/task.entity.js';
import type { CreatePhaseDto, UpdatePhaseDto } from './dto/phase.dto.js';
import { Phase } from './entities/phase.entity.js';

@Injectable()
export class PhasesService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly activities: ActivitiesService,
  ) {}

  async findAll(user: AuthUser, projectId?: string) {
    return this.db.manager.find(Phase, {
      where: await this.access.inProjects(user, projectId),
      order: { projectId: 'ASC', order: 'ASC' },
    });
  }

  /** Adds a phase after the project's last one. */
  async create(user: AuthUser, dto: CreatePhaseDto) {
    const { projectId } = dto;
    assertDateOrder(dto.startDate, dto.dueDate);
    return this.db.transaction(async (em) => {
      await this.access.managedProject(user, projectId, em);
      await this.access.lockProject(em, projectId);
      const last = await em.maximum(Phase, 'order', { projectId });
      const { id } = await em.save(
        em.create(Phase, { ...dto, order: (last ?? 0) + 1 }),
      );
      return em.findOneByOrFail(Phase, { id });
    });
  }

  async update(user: AuthUser, id: string, dto: UpdatePhaseDto) {
    return this.change(user, id, async (em, phase) => {
      const next = { ...phase, ...defined(dto) };
      assertDateOrder(next.startDate, next.dueDate);
      await em.save(Phase, next);
    });
  }

  /** Its tasks stay in the project, without a phase. */
  async remove(user: AuthUser, id: string) {
    await this.change(user, id, async (em, phase) => {
      if (phase.approvedAt) {
        throw new ConflictException("An approved phase can't be deleted");
      }
      await em.delete(Phase, { id });
    });
  }

  async approve(user: AuthUser, id: string) {
    return this.change(user, id, async (em, phase) => {
      const { projectId, name } = phase;
      if (phase.approvedAt) {
        throw new ConflictException(`“${name}” is already approved`);
      }
      const blocker = blockingPhase(
        phase,
        await em.findBy(Phase, { projectId }),
      );
      if (blocker) {
        throw new ConflictException(`Approve “${blocker.name}” first`);
      }
      const open = await em.countBy(Task, { phaseId: id, status: Not('done') });
      if (open) {
        throw new ConflictException(
          `Finish every task first; ${open} still open`,
        );
      }
      await em.update(
        Phase,
        { id },
        { approvedAt: new Date(), approvedById: user.userId },
      );
      await this.activities.log(
        em,
        user,
        projectId,
        `approved phase “${name}”`,
      );
    });
  }

  /** Undoes an approval, as long as no later phase has begun. */
  async reopen(user: AuthUser, id: string) {
    return this.change(user, id, async (em, phase) => {
      const { projectId, name, order } = phase;
      if (!phase.approvedAt) {
        throw new ConflictException(`“${name}” is not approved`);
      }
      const later = await em.findBy(Phase, {
        projectId,
        order: MoreThan(order),
      });
      const tasks = await em.findBy(Task, {
        phaseId: In(later.map((p) => p.id)),
      });
      if (
        later.some((p) => p.approvedAt) ||
        tasks.some((t) => isStarted(t.status))
      ) {
        throw new ConflictException(
          "A later phase has already started, so this one can't be reopened",
        );
      }
      await em.update(Phase, { id }, { approvedAt: null, approvedById: null });
      await this.activities.log(
        em,
        user,
        projectId,
        `reopened phase “${name}”`,
      );
    });
  }

  /** Runs a change on a phase the user manages, one at a time per project. */
  private async change(
    user: AuthUser,
    id: string,
    apply: (em: EntityManager, phase: Phase) => Promise<void>,
  ): Promise<Phase | null> {
    return this.db.transaction(async (em) => {
      const found = await em.findOneBy(Phase, { id });
      if (!found) throw new NotFoundException('Phase not found');
      await this.access.managedProject(user, found.projectId, em);
      await this.access.lockProject(em, found.projectId);
      const phase = await em.findOneBy(Phase, { id });
      if (!phase) throw new NotFoundException('Phase not found');
      await apply(em, phase);
      return em.findOneBy(Phase, { id });
    });
  }
}
