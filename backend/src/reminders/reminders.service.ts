import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { MailService } from '../mail/mail.service.js';
import {
  reminderEmail,
  type ReminderSection,
  type ReminderTask,
} from '../mail/templates.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';

interface OpenTask {
  key: string;
  title: string;
  project: string;
  ownerId: string;
  orgId: string;
  dueDate: string | null;
  assigneeId: string | null;
  reviewerId: string | null;
  status: string;
  priority: string;
}

interface Recipient {
  id: string;
  name: string;
  email: string;
  role: Role;
  orgId: string;
  organization: string;
  lastReminderOn: string | null;
}

const CHECK_EVERY_MS = 10 * 60_000;
const PRIORITY = ['urgent', 'high', 'medium', 'low'];

/** Sorted by due date (none last), then priority */
const byUrgency = (a: OpenTask, b: OpenTask) =>
  (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
  PRIORITY.indexOf(a.priority) - PRIORITY.indexOf(b.priority);

/**
 * The daily email: each person's overdue, due-today and other open tasks, and
 * for managers what is overdue in the projects they look after. It goes out
 * once a day, from REMINDER_HOUR in REMINDER_TIME_ZONE. The server checks every
 * ten minutes, so a sleeping free instance catches up when it wakes; an outside
 * scheduler can also call POST /api/reminders/run.
 */
@Injectable()
export class RemindersService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(RemindersService.name);
  private timers: NodeJS.Timeout[] = [];
  private running = false;

  constructor(
    private readonly db: DataSource,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get('REMINDERS') === 'off') return;
    this.timers = [
      setTimeout(() => void this.tick(), 60_000),
      setInterval(() => void this.tick(), CHECK_EVERY_MS),
    ];
    for (const timer of this.timers) timer.unref();
  }

  onApplicationShutdown() {
    for (const timer of this.timers) clearTimeout(timer);
  }

  /** Today's date and hour where the reminders are sent. */
  now(date = new Date()) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: this.config.get('REMINDER_TIME_ZONE', 'Europe/Ljubljana'),
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(date)
        .map((p) => [p.type, p.value]),
    );
    return {
      day: `${parts.year}-${parts.month}-${parts.day}`,
      hour: Number(parts.hour),
    };
  }

  private async tick() {
    const { day, hour } = this.now();
    if (this.running || hour < Number(this.config.get('REMINDER_HOUR', 7))) {
      return;
    }
    this.running = true;
    try {
      const result = await this.sendDaily(day);
      if (result.sent || result.failed) {
        this.logger.log(
          `Daily reminders: ${result.sent} sent, ${result.failed} failed`,
        );
      }
    } catch (error) {
      this.logger.error(`Daily reminders failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** Sends today's email to everyone who hasn't had it yet and has something to do. */
  async sendDaily(today = this.now().day) {
    const result = { sent: 0, failed: 0, nothingToDo: 0 };
    if (!this.mail.enabled) return result;
    const recipients = await this.recipients(today);
    const tasks = await this.openTasks([
      ...new Set(recipients.map((r) => r.orgId)),
    ]);
    const names = await this.names(tasks);
    for (const person of recipients) {
      const email = this.emailFor(person, tasks, names, today);
      if (!email) {
        result.nothingToDo++;
        continue;
      }
      // Claimed first, so two servers or a quick second run can't send it twice
      const claim = await this.db
        .createQueryBuilder()
        .update(User)
        .set({ lastReminderOn: today })
        .where('id = :id', { id: person.id })
        .andWhere('("lastReminderOn" IS NULL OR "lastReminderOn" < :today)', {
          today,
        })
        .execute();
      if (!claim.affected) continue;
      if (await this.mail.send(email)) {
        result.sent++;
      } else {
        result.failed++;
        await this.db
          .getRepository(User)
          .update({ id: person.id }, { lastReminderOn: person.lastReminderOn });
      }
    }
    return result;
  }

  /** The person's email for today, sent now whether or not they had it; false when there is nothing to remind them of. */
  async sendNow(userId: string) {
    const today = this.now().day;
    const [person] = await this.recipients(today, userId);
    if (!person) return { sent: false, empty: true };
    const tasks = await this.openTasks([person.orgId]);
    const email = this.emailFor(person, tasks, await this.names(tasks), today);
    if (!email) return { sent: false, empty: true };
    return { sent: await this.mail.send(email), empty: false };
  }

  private async recipients(today: string, onlyId?: string) {
    const query = this.db
      .getRepository(User)
      .createQueryBuilder('u')
      .innerJoin('u.organization', 'o')
      .select([
        'u.id AS id',
        'u.name AS name',
        'u.email AS email',
        'u.role AS role',
        'u.orgId AS "orgId"',
        'o.name AS organization',
        `to_char(u."lastReminderOn", 'YYYY-MM-DD') AS "lastReminderOn"`,
      ])
      .where('u.isActive')
      .andWhere(`o.status = 'active'`);
    if (onlyId) {
      query.andWhere('u.id = :onlyId', { onlyId });
    } else {
      query
        .andWhere(
          `COALESCE((u.preferences ->> 'emailReminders')::boolean, true)`,
        )
        .andWhere('(u.lastReminderOn IS NULL OR u.lastReminderOn < :today)', {
          today,
        });
    }
    return query.getRawMany<Recipient>();
  }

  /** Unfinished tasks in running projects. Backlog items only count once they have a due date. */
  private async openTasks(orgIds: string[]): Promise<OpenTask[]> {
    if (!orgIds.length) return [];
    return this.db.query(
      `SELECT p.key || '-' || t.number AS key, t.title, p.name AS project,
              p."ownerId", p."orgId", to_char(t."dueDate", 'YYYY-MM-DD') AS "dueDate",
              t."assigneeId", t."reviewerId", t.status, t.priority
         FROM tasks t JOIN projects p ON p.id = t."projectId"
        WHERE p."orgId" = ANY($1) AND p.status IN ('planning', 'active')
          AND t.status <> 'done' AND (t.status <> 'backlog' OR t."dueDate" IS NOT NULL)`,
      [orgIds],
    );
  }

  private async names(tasks: OpenTask[]) {
    const ids = [...new Set(tasks.flatMap((t) => t.assigneeId ?? []))];
    const people = ids.length
      ? await this.db.getRepository(User).find({
          select: { id: true, name: true },
          where: ids.map((id) => ({ id })),
        })
      : [];
    return new Map(people.map((p) => [p.id, p.name]));
  }

  private emailFor(
    person: Recipient,
    all: OpenTask[],
    names: Map<string, string>,
    today: string,
  ) {
    const tasks = all.filter((t) => t.orgId === person.orgId).sort(byUrgency);
    const show = (list: OpenTask[], limit: number, withAssignee = false) => ({
      total: list.length,
      tasks: list.slice(0, limit).map((t): ReminderTask => ({
        key: t.key,
        title: t.title,
        project: t.project,
        dueDate: t.dueDate,
        ...(withAssignee && {
          assignee: (t.assigneeId && names.get(t.assigneeId)) || 'Unassigned',
        }),
      })),
    });
    const isLate = (t: OpenTask) => !!t.dueDate && t.dueDate < today;
    const mine = tasks.filter((t) => t.assigneeId === person.id);
    const others =
      person.role === Role.ADMIN
        ? tasks
        : person.role === Role.PROJECT_MANAGER
          ? tasks.filter((t) => t.ownerId === person.id)
          : [];
    const toReview = tasks.filter(
      (t) => t.status === 'review' && t.reviewerId === person.id,
    );
    const sections: ReminderSection[] = [
      { title: 'Overdue', urgent: true, ...show(mine.filter(isLate), 15) },
      {
        title: 'Waiting for your review',
        review: true,
        ...show(toReview, 15, true),
      },
      {
        title: 'Due today',
        ...show(
          mine.filter((t) => t.dueDate === today),
          15,
        ),
      },
      {
        title: 'Also open',
        ...show(
          mine.filter((t) => !t.dueDate || t.dueDate > today),
          10,
        ),
      },
      {
        title:
          person.role === Role.ADMIN
            ? `Overdue across ${person.organization}`
            : 'Overdue in your projects',
        urgent: true,
        ...show(
          others.filter((t) => isLate(t) && t.assigneeId !== person.id),
          15,
          true,
        ),
      },
    ].filter((s) => s.total > 0);
    if (!sections.length) return null;
    return reminderEmail({
      to: { email: person.email, name: person.name },
      organization: person.organization,
      today,
      sections,
      appUrl: this.mail.appUrl,
    });
  }
}
