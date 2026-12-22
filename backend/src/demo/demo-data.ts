// The frontend's demo workspace (frontend/src/lib/seed.ts), so both show the same data.
import type { Priority, TaskStatus, TaskType } from '../common/enums.js';
import { day } from '../common/utils.js';
import type { Expense } from '../expenses/entities/expense.entity.js';
import type { Milestone } from '../milestones/entities/milestone.entity.js';
import type { Organization } from '../organizations/entities/organization.entity.js';
import type { Phase } from '../phases/entities/phase.entity.js';
import type { Project } from '../projects/entities/project.entity.js';
import type { Risk } from '../risks/entities/risk.entity.js';
import type { Sprint } from '../sprints/entities/sprint.entity.js';
import type { Subtask } from '../tasks/entities/subtask.entity.js';
import type { Task } from '../tasks/entities/task.entity.js';
import type { TimeEntry } from '../time/entities/time-entry.entity.js';
import type { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';

/** An entity's plain columns, with dates written as text. */
type Seed<T, K extends keyof T> = {
  [P in K]: Date extends T[P] ? string | Extract<T[P], null> : T[P];
};

type OrganizationSeed = Seed<
  Organization,
  'id' | 'name' | 'plan' | 'status' | 'currency' | 'weekStartsOn' | 'createdAt'
>;
type MemberSeed = Seed<
  User,
  | 'id'
  | 'orgId'
  | 'name'
  | 'email'
  | 'role'
  | 'title'
  | 'color'
  | 'capacityHours'
>;
type ProjectSeed = Seed<
  Project,
  Exclude<
    keyof Project,
    | 'organization'
    | 'owner'
    | 'members'
    | 'deletionRequestedAt'
    | 'deletionRequestedById'
    | 'deletionRequestedBy'
    | 'deletionReason'
  >
> & { memberIds: string[] };
type MilestoneSeed = Seed<Milestone, Exclude<keyof Milestone, 'project'>>;
type SprintSeed = Seed<Sprint, Exclude<keyof Sprint, 'project'>>;
type PhaseSeed = Seed<Phase, Exclude<keyof Phase, 'project' | 'approvedBy'>>;
type TaskSeed = Seed<
  Task,
  Exclude<
    keyof Task,
    | 'project'
    | 'assignee'
    | 'milestone'
    | 'sprint'
    | 'phase'
    | 'subtasks'
    | 'comments'
    | 'attachments'
    | 'reviewer'
  >
> & {
  subtasks: Seed<Subtask, 'id' | 'title' | 'done'>[];
  comments: { id: string; authorId: string; body: string; createdAt: string }[];
};
type TimeEntrySeed = Seed<
  TimeEntry,
  Exclude<keyof TimeEntry, 'task' | 'member'>
>;
type ExpenseSeed = Seed<Expense, Exclude<keyof Expense, 'project'>>;
type RiskSeed = Seed<Risk, Exclude<keyof Risk, 'project' | 'owner'>>;
type ActivitySeed = {
  id: string;
  memberId: string;
  projectId: string;
  message: string;
  at: string;
};

const HOUR_MS = 60 * 60 * 1000;
const subHours = (d: Date, n: number) => new Date(d.getTime() - n * HOUR_MS);
const subDays = (d: Date, n: number) => subHours(d, n * 24);
const addDays = (d: Date, n: number) => subDays(d, -n);

const SUPER_ADMIN: MemberSeed = {
  id: 'm0',
  orgId: null,
  name: 'Elena Ruiz',
  email: 'super@pmk.dev',
  role: Role.SUPER_ADMIN,
  title: 'System Owner',
  color: '#475569',
  capacityHours: 40,
};

/** Dates are relative to `now`, so the demo always looks current. Ids are short names; the seed script swaps them for real ones. */
export function createDemoData(now = new Date()) {
  const d = (offset: number) => day(offset, now);
  const iso = now.toISOString();

  const organizations: OrganizationSeed[] = [
    {
      id: 'o1',
      name: 'Brightline Digital',
      plan: 'business',
      status: 'active',
      currency: 'EUR',
      weekStartsOn: 1,
      createdAt: subDays(now, 210).toISOString(),
    },
    {
      id: 'o2',
      name: 'Alpine Build Co',
      plan: 'starter',
      status: 'active',
      currency: 'CHF',
      weekStartsOn: 1,
      createdAt: subDays(now, 64).toISOString(),
    },
    {
      id: 'o3',
      name: 'Harbor Events',
      plan: 'starter',
      status: 'suspended',
      currency: 'EUR',
      weekStartsOn: 1,
      createdAt: subDays(now, 120).toISOString(),
    },
  ];

  const members: MemberSeed[] = [
    SUPER_ADMIN,
    {
      id: 'm1',
      orgId: 'o1',
      name: 'Amina Koval',
      email: 'amina@pmk.dev',
      role: Role.ADMIN,
      title: 'Head of Delivery',
      color: '#6366f1',
      capacityHours: 40,
    },
    {
      id: 'm2',
      orgId: 'o1',
      name: 'Luka Novak',
      email: 'luka@pmk.dev',
      role: Role.PROJECT_MANAGER,
      title: 'Project Manager',
      color: '#0ea5e9',
      capacityHours: 40,
    },
    {
      id: 'm3',
      orgId: 'o1',
      name: 'Sara Horvat',
      email: 'sara@pmk.dev',
      role: Role.STAFF,
      title: 'Frontend Engineer',
      color: '#10b981',
      capacityHours: 40,
    },
    {
      id: 'm4',
      orgId: 'o1',
      name: 'David Mensah',
      email: 'david@pmk.dev',
      role: Role.STAFF,
      title: 'Backend Engineer',
      color: '#f59e0b',
      capacityHours: 40,
    },
    {
      id: 'm5',
      orgId: 'o1',
      name: 'Nina Zupan',
      email: 'nina@pmk.dev',
      role: Role.STAFF,
      title: 'Product Designer',
      color: '#ec4899',
      capacityHours: 32,
    },
    {
      id: 'm6',
      orgId: 'o1',
      name: 'Jon Petek',
      email: 'jon@pmk.dev',
      role: Role.STAFF,
      title: 'Client Stakeholder',
      color: '#8b5cf6',
      capacityHours: 8,
    },
    {
      id: 'm7',
      orgId: 'o2',
      name: 'Petra Keller',
      email: 'petra@alpine.dev',
      role: Role.ADMIN,
      title: 'Operations Director',
      color: '#14b8a6',
      capacityHours: 40,
    },
    {
      id: 'm8',
      orgId: 'o2',
      name: 'Tomas Frei',
      email: 'tomas@alpine.dev',
      role: Role.PROJECT_MANAGER,
      title: 'Construction Manager',
      color: '#f59e0b',
      capacityHours: 40,
    },
    {
      id: 'm9',
      orgId: 'o2',
      name: 'Eva Lang',
      email: 'eva@alpine.dev',
      role: Role.STAFF,
      title: 'Architect',
      color: '#ec4899',
      capacityHours: 40,
    },
    {
      id: 'm10',
      orgId: 'o2',
      name: 'Marko Bianchi',
      email: 'marko@alpine.dev',
      role: Role.STAFF,
      title: 'Site Engineer',
      color: '#0ea5e9',
      capacityHours: 40,
    },
    {
      id: 'm11',
      orgId: 'o3',
      name: 'Olga Stein',
      email: 'olga@harbor.dev',
      role: Role.ADMIN,
      title: 'Founder',
      color: '#ef4444',
      capacityHours: 40,
    },
  ];

  const projects: ProjectSeed[] = [
    {
      id: 'p1',
      orgId: 'o1',
      methodology: 'scrum',
      wipLimits: {},
      name: 'Website Redesign',
      key: 'WEB',
      description:
        'Refresh the marketing site with a new design system, faster pages and better SEO.',
      color: '#6366f1',
      status: 'active',
      startDate: d(-30),
      dueDate: d(25),
      ownerId: 'm2',
      memberIds: ['m2', 'm3', 'm5', 'm6'],
      budget: 24000,
      createdAt: iso,
    },
    {
      id: 'p2',
      orgId: 'o1',
      methodology: 'kanban',
      wipLimits: { todo: 6, in_progress: 3, review: 3 },
      name: 'Mobile App v2',
      key: 'APP',
      description:
        'Second major release of the customer mobile app with offline mode and push notifications.',
      color: '#0ea5e9',
      status: 'active',
      startDate: d(-14),
      dueDate: d(60),
      ownerId: 'm1',
      memberIds: ['m1', 'm3', 'm4', 'm5'],
      budget: 58000,
      createdAt: iso,
    },
    {
      id: 'p3',
      orgId: 'o1',
      methodology: 'waterfall',
      wipLimits: {},
      name: 'Data Platform Migration',
      key: 'DATA',
      description:
        'Move reporting workloads to the new warehouse and retire legacy ETL jobs.',
      color: '#10b981',
      status: 'active',
      startDate: d(-20),
      dueDate: d(95),
      ownerId: 'm2',
      memberIds: ['m2', 'm4'],
      budget: 40000,
      createdAt: iso,
    },
    {
      id: 'p4',
      orgId: 'o1',
      methodology: 'kanban',
      wipLimits: {},
      name: 'Q3 Marketing Campaign',
      key: 'MKT',
      description:
        'Launch campaign assets, landing pages and analytics for the Q3 product launch.',
      color: '#f59e0b',
      status: 'completed',
      startDate: d(-80),
      dueDate: d(-12),
      ownerId: 'm2',
      memberIds: ['m2', 'm5', 'm6'],
      budget: 12000,
      createdAt: iso,
    },
    {
      id: 'p5',
      orgId: 'o2',
      methodology: 'waterfall',
      wipLimits: {},
      name: 'Lakeside Office Build',
      key: 'LAKE',
      description: 'Three-storey office building, from permits to handover.',
      color: '#14b8a6',
      status: 'active',
      startDate: d(-60),
      dueDate: d(240),
      ownerId: 'm8',
      memberIds: ['m8', 'm9', 'm10'],
      budget: 1850000,
      createdAt: iso,
    },
    {
      id: 'p6',
      orgId: 'o2',
      methodology: 'kanban',
      wipLimits: { in_progress: 2 },
      name: 'Maintenance Requests',
      key: 'FIX',
      description: 'Incoming repair requests from building tenants.',
      color: '#f59e0b',
      status: 'active',
      startDate: d(-30),
      dueDate: d(180),
      ownerId: 'm8',
      memberIds: ['m8', 'm10'],
      budget: 60000,
      createdAt: iso,
    },
  ];

  const milestones: MilestoneSeed[] = [
    {
      id: 'ms1',
      projectId: 'p1',
      title: 'Design system approved',
      description: '',
      dueDate: d(-5),
      done: true,
    },
    {
      id: 'ms2',
      projectId: 'p1',
      title: 'Beta site live',
      description: '',
      dueDate: d(12),
      done: false,
    },
    {
      id: 'ms3',
      projectId: 'p1',
      title: 'Public launch',
      description: '',
      dueDate: d(25),
      done: false,
    },
    {
      id: 'ms4',
      projectId: 'p2',
      title: 'Offline mode MVP',
      description: '',
      dueDate: d(20),
      done: false,
    },
    {
      id: 'ms5',
      projectId: 'p2',
      title: 'App store submission',
      description: '',
      dueDate: d(55),
      done: false,
    },
    {
      id: 'ms6',
      projectId: 'p3',
      title: 'Warehouse provisioned',
      description: '',
      dueDate: d(30),
      done: false,
    },
    {
      id: 'ms7',
      projectId: 'p4',
      title: 'Campaign launch',
      description: '',
      dueDate: d(-15),
      done: true,
    },
  ];

  type T = [
    string,
    string,
    TaskStatus,
    Priority,
    string | null,
    number,
    number,
    number,
    string[],
    string | null,
  ];
  // [project, title, status, priority, assignee, startOffset, dueOffset, estimate, labels, milestone]
  const raw: T[] = [
    [
      'p1',
      'Audit current site content',
      'done',
      'medium',
      'm2',
      -30,
      -24,
      6,
      ['research'],
      'ms1',
    ],
    [
      'p1',
      'Create design tokens & typography scale',
      'done',
      'high',
      'm5',
      -24,
      -12,
      12,
      ['design'],
      'ms1',
    ],
    [
      'p1',
      'Homepage hero & navigation',
      'review',
      'high',
      'm3',
      -10,
      2,
      10,
      ['frontend'],
      'ms2',
    ],
    [
      'p1',
      'Pricing page layout',
      'in_progress',
      'medium',
      'm3',
      -4,
      5,
      8,
      ['frontend'],
      'ms2',
    ],
    [
      'p1',
      'Blog template with MDX',
      'todo',
      'medium',
      'm3',
      2,
      9,
      8,
      ['frontend'],
      'ms2',
    ],
    [
      'p1',
      'Illustration set for features',
      'in_progress',
      'low',
      'm5',
      -6,
      6,
      14,
      ['design'],
      'ms2',
    ],
    [
      'p1',
      'SEO metadata & sitemap',
      'todo',
      'high',
      'm3',
      6,
      14,
      4,
      ['seo'],
      'ms3',
    ],
    [
      'p1',
      'Stakeholder review session',
      'todo',
      'medium',
      'm6',
      10,
      11,
      2,
      ['meeting'],
      'ms3',
    ],
    [
      'p1',
      'Accessibility audit (WCAG AA)',
      'backlog',
      'high',
      null,
      14,
      20,
      6,
      ['qa'],
      'ms3',
    ],
    [
      'p1',
      'Fix broken links from migration',
      'todo',
      'urgent',
      'm3',
      -3,
      -1,
      3,
      ['bug'],
      null,
    ],
    [
      'p2',
      'Offline sync architecture spike',
      'done',
      'high',
      'm4',
      -14,
      -7,
      10,
      ['backend', 'research'],
      'ms4',
    ],
    [
      'p2',
      'Local database schema',
      'in_progress',
      'high',
      'm4',
      -6,
      4,
      12,
      ['backend'],
      'ms4',
    ],
    [
      'p2',
      'Push notification service',
      'todo',
      'medium',
      'm4',
      4,
      18,
      16,
      ['backend'],
      'ms4',
    ],
    [
      'p2',
      'Onboarding screens redesign',
      'review',
      'medium',
      'm5',
      -8,
      1,
      10,
      ['design'],
      null,
    ],
    [
      'p2',
      'Implement onboarding flow',
      'in_progress',
      'medium',
      'm3',
      -2,
      8,
      12,
      ['frontend'],
      null,
    ],
    [
      'p2',
      'Crash on Android 12 when opening camera',
      'in_progress',
      'urgent',
      'm3',
      -1,
      0,
      4,
      ['bug'],
      null,
    ],
    [
      'p2',
      'Settings screen & preferences',
      'todo',
      'low',
      'm3',
      8,
      16,
      8,
      ['frontend'],
      null,
    ],
    [
      'p2',
      'Conflict resolution for offline edits',
      'backlog',
      'high',
      'm4',
      18,
      30,
      20,
      ['backend'],
      'ms4',
    ],
    [
      'p2',
      'App store screenshots',
      'backlog',
      'low',
      'm5',
      40,
      50,
      6,
      ['design'],
      'ms5',
    ],
    [
      'p2',
      'Beta testing with 50 users',
      'backlog',
      'medium',
      'm1',
      30,
      45,
      10,
      ['qa'],
      'ms5',
    ],
    [
      'p3',
      'Inventory legacy ETL jobs',
      'todo',
      'high',
      'm4',
      10,
      20,
      12,
      ['research'],
      'ms6',
    ],
    [
      'p3',
      'Choose warehouse vendor',
      'in_progress',
      'urgent',
      'm2',
      -2,
      7,
      6,
      ['decision'],
      'ms6',
    ],
    [
      'p3',
      'Define data retention policy',
      'backlog',
      'medium',
      'm2',
      20,
      30,
      4,
      ['policy'],
      null,
    ],
    [
      'p3',
      'Migration runbook',
      'backlog',
      'medium',
      'm4',
      30,
      45,
      8,
      ['docs'],
      null,
    ],
    [
      'p4',
      'Landing page copy',
      'done',
      'medium',
      'm2',
      -80,
      -60,
      6,
      ['content'],
      'ms7',
    ],
    [
      'p4',
      'Ad creatives',
      'done',
      'high',
      'm5',
      -70,
      -45,
      16,
      ['design'],
      'ms7',
    ],
    [
      'p4',
      'Analytics dashboard setup',
      'done',
      'medium',
      'm2',
      -50,
      -30,
      6,
      ['analytics'],
      'ms7',
    ],
    [
      'p4',
      'Post-campaign report',
      'done',
      'low',
      'm2',
      -20,
      -12,
      4,
      ['report'],
      null,
    ],
    [
      'p1',
      'Analytics review of the old site',
      'done',
      'medium',
      'm2',
      -38,
      -33,
      5,
      ['research'],
      null,
    ],
    [
      'p1',
      'Competitor benchmark',
      'done',
      'low',
      'm5',
      -36,
      -28,
      4,
      ['research'],
      null,
    ],
    [
      'p1',
      'Footer & legal pages',
      'done',
      'medium',
      'm3',
      -6,
      -4,
      5,
      ['frontend'],
      null,
    ],
    [
      'p1',
      'Cookie consent banner',
      'done',
      'medium',
      'm3',
      -5,
      -2,
      3,
      ['frontend'],
      null,
    ],
    [
      'p2',
      'Biometric login',
      'done',
      'high',
      'm4',
      -30,
      -20,
      12,
      ['backend'],
      null,
    ],
    ['p2', 'Dark theme', 'done', 'low', 'm3', -24, -16, 8, ['frontend'], null],
    [
      'p2',
      'Crash reporting',
      'done',
      'medium',
      'm4',
      -12,
      -4,
      5,
      ['backend'],
      null,
    ],
    [
      'p3',
      'Stakeholder interviews',
      'done',
      'high',
      'm2',
      -20,
      -12,
      10,
      ['research'],
      null,
    ],
    [
      'p3',
      'Current-state assessment',
      'done',
      'high',
      'm4',
      -14,
      -4,
      16,
      ['docs'],
      null,
    ],
    ['p5', 'Site survey', 'done', 'high', 'm10', -60, -48, 24, ['site'], null],
    [
      'p5',
      'Building permit application',
      'done',
      'urgent',
      'm8',
      -55,
      -22,
      30,
      ['permits'],
      null,
    ],
    [
      'p5',
      'Floor plans',
      'in_progress',
      'high',
      'm9',
      -20,
      12,
      60,
      ['design'],
      null,
    ],
    [
      'p5',
      'Structural calculations',
      'todo',
      'high',
      'm10',
      5,
      25,
      40,
      ['engineering'],
      null,
    ],
    [
      'p5',
      'Foundation works',
      'backlog',
      'high',
      'm10',
      41,
      75,
      120,
      ['site'],
      null,
    ],
    [
      'p5',
      'Final inspection',
      'backlog',
      'medium',
      'm8',
      215,
      225,
      8,
      ['permits'],
      null,
    ],
    [
      'p6',
      'Heating fault, building B',
      'in_progress',
      'urgent',
      'm10',
      -2,
      1,
      6,
      ['heating'],
      null,
    ],
    [
      'p6',
      'Replace lobby lighting',
      'todo',
      'low',
      'm10',
      1,
      9,
      5,
      ['electrical'],
      null,
    ],
    [
      'p6',
      'Repair parking gate',
      'done',
      'medium',
      'm10',
      -9,
      -5,
      4,
      ['access'],
      null,
    ],
  ];

  const sprints: SprintSeed[] = [
    {
      id: 's1',
      projectId: 'p1',
      name: 'Sprint 1',
      goal: 'Know where the current site falls short',
      startDate: d(-38),
      endDate: d(-25),
      status: 'completed',
      committedPoints: 11,
      completedPoints: 8,
    },
    {
      id: 's2',
      projectId: 'p1',
      name: 'Sprint 2',
      goal: 'Agree on the design system',
      startDate: d(-24),
      endDate: d(-11),
      status: 'completed',
      committedPoints: 13,
      completedPoints: 11,
    },
    {
      id: 's3',
      projectId: 'p1',
      name: 'Sprint 3',
      goal: 'Core marketing pages ready for review',
      startDate: d(-6),
      endDate: d(7),
      status: 'active',
      committedPoints: 0,
      completedPoints: 0,
    },
    {
      id: 's4',
      projectId: 'p1',
      name: 'Sprint 4',
      goal: 'Blog and search readiness',
      startDate: d(8),
      endDate: d(21),
      status: 'planned',
      committedPoints: 0,
      completedPoints: 0,
    },
  ];

  const phase = (
    id: string,
    projectId: string,
    order: number,
    name: string,
    deliverable: string,
    from: number,
    to: number,
    approvedById: string | null = null,
  ): PhaseSeed => ({
    id,
    projectId,
    name,
    deliverable,
    startDate: d(from),
    dueDate: d(to),
    order,
    approvedAt: approvedById ? addDays(now, to).toISOString() : null,
    approvedById,
  });
  const phases: PhaseSeed[] = [
    phase(
      'ph1',
      'p3',
      1,
      'Discovery',
      'Approved current-state report',
      -20,
      -3,
      'm2',
    ),
    phase('ph2', 'p3', 2, 'Design', 'Signed-off target architecture', -2, 20),
    phase(
      'ph3',
      'p3',
      3,
      'Migration',
      'All workloads running in the new warehouse',
      21,
      60,
    ),
    phase(
      'ph4',
      'p3',
      4,
      'Validation',
      'Reports reconciled against the old system',
      61,
      80,
    ),
    phase('ph5', 'p3', 5, 'Cutover', 'Legacy jobs switched off', 81, 95),
    phase('ph6', 'p5', 1, 'Permits', 'Building permit granted', -60, -21, 'm8'),
    phase('ph7', 'p5', 2, 'Design', 'Plans ready for construction', -20, 40),
    phase(
      'ph8',
      'p5',
      3,
      'Construction',
      'Building shell and interior complete',
      41,
      210,
    ),
    phase(
      'ph9',
      'p5',
      4,
      'Handover',
      'Inspection passed and keys handed over',
      211,
      240,
    ),
  ];

  // title -> [type, story points, sprint, phase]
  const plan: Record<
    string,
    [TaskType, number | null, string | null, string | null]
  > = {
    'Analytics review of the old site': ['task', 5, 's1', null],
    'Competitor benchmark': ['task', 3, 's1', null],
    'Audit current site content': ['task', 3, 's2', null],
    'Create design tokens & typography scale': ['story', 8, 's2', null],
    'Homepage hero & navigation': ['story', 5, 's3', null],
    'Pricing page layout': ['story', 5, 's3', null],
    'Illustration set for features': ['task', 3, 's3', null],
    'Fix broken links from migration': ['bug', 2, 's3', null],
    'Footer & legal pages': ['story', 3, 's3', null],
    'Cookie consent banner': ['story', 2, 's3', null],
    'Blog template with MDX': ['story', 5, 's4', null],
    'SEO metadata & sitemap': ['task', 3, 's4', null],
    'Stakeholder review session': ['task', 1, null, null],
    'Accessibility audit (WCAG AA)': ['task', 5, null, null],
    'Crash on Android 12 when opening camera': ['bug', null, null, null],
    'Stakeholder interviews': ['task', null, null, 'ph1'],
    'Current-state assessment': ['task', null, null, 'ph1'],
    'Inventory legacy ETL jobs': ['task', null, null, 'ph2'],
    'Choose warehouse vendor': ['task', null, null, 'ph2'],
    'Define data retention policy': ['task', null, null, 'ph3'],
    'Migration runbook': ['task', null, null, 'ph3'],
    'Site survey': ['task', null, null, 'ph6'],
    'Building permit application': ['task', null, null, 'ph6'],
    'Floor plans': ['task', null, null, 'ph7'],
    'Structural calculations': ['task', null, null, 'ph7'],
    'Foundation works': ['task', null, null, 'ph8'],
    'Final inspection': ['task', null, null, 'ph9'],
  };

  const orderBy: Record<string, number> = {};
  const tasks: TaskSeed[] = raw.map(
    (
      [
        projectId,
        title,
        status,
        priority,
        assigneeId,
        s,
        due,
        est,
        labels,
        milestoneId,
      ],
      i,
    ) => {
      orderBy[status] = (orderBy[status] ?? 0) + 1;
      const [type, storyPoints, sprintId, phaseId] = plan[title] ?? [
        'task',
        null,
        null,
        null,
      ];
      return {
        id: `t${i + 1}`,
        number: i + 1,
        projectId,
        title,
        description: '',
        status,
        priority,
        assigneeId,
        startDate: d(s),
        dueDate: d(due),
        estimateHours: est,
        labels,
        reviewerId: null,
        reviewRequestedAt:
          status === 'review' ? subHours(now, 3 + i).toISOString() : null,
        subtasks:
          i % 3 === 0
            ? [
                { id: `st${i}a`, title: 'Draft', done: true },
                {
                  id: `st${i}b`,
                  title: 'Review with team',
                  done: status === 'done',
                },
                { id: `st${i}c`, title: 'Finalize', done: status === 'done' },
              ]
            : [],
        comments:
          i % 4 === 1 && i < 28
            ? [
                {
                  id: `c${i}`,
                  authorId: 'm2',
                  body: "Let's keep this scoped tightly — ping me if it grows.",
                  createdAt: subHours(now, 20 + i).toISOString(),
                },
              ]
            : [],
        milestoneId,
        type,
        storyPoints,
        sprintId,
        phaseId,
        order: orderBy[status]! * 1000,
        createdAt: addDays(now, Math.min(-1, s - 2)).toISOString(),
        completedAt: status === 'done' ? addDays(now, due).toISOString() : null,
      };
    },
  );

  const timeEntries: TimeEntrySeed[] = [];
  let te = 0;
  tasks
    .filter(
      (t) =>
        t.assigneeId &&
        (t.status === 'done' ||
          t.status === 'in_progress' ||
          t.status === 'review'),
    )
    .forEach((t, i) => {
      for (let k = 0; k < 3; k++) {
        timeEntries.push({
          id: `te${++te}`,
          taskId: t.id,
          memberId: t.assigneeId!,
          date: d(-((i + k * 2) % 12)),
          hours: [1.5, 2, 3, 4][(i + k) % 4]!,
          note:
            k === 0
              ? 'Initial work'
              : k === 1
                ? 'Iteration'
                : 'Polish & review fixes',
          billable: (i + k) % 3 !== 0,
        });
      }
    });

  const expenses: ExpenseSeed[] = [
    {
      id: 'e1',
      projectId: 'p1',
      title: 'Design team hours',
      category: 'Labor',
      amount: 9200,
      date: d(-20),
    },
    {
      id: 'e2',
      projectId: 'p1',
      title: 'Stock photography license',
      category: 'Software',
      amount: 450,
      date: d(-15),
    },
    {
      id: 'e3',
      projectId: 'p1',
      title: 'CMS subscription',
      category: 'Software',
      amount: 1200,
      date: d(-10),
    },
    {
      id: 'e4',
      projectId: 'p2',
      title: 'Engineering sprint 1–2',
      category: 'Labor',
      amount: 18500,
      date: d(-8),
    },
    {
      id: 'e5',
      projectId: 'p2',
      title: 'Test devices',
      category: 'Hardware',
      amount: 2600,
      date: d(-12),
    },
    {
      id: 'e6',
      projectId: 'p2',
      title: 'Push provider',
      category: 'Services',
      amount: 300,
      date: d(-3),
    },
    {
      id: 'e7',
      projectId: 'p4',
      title: 'Paid ads',
      category: 'Services',
      amount: 8400,
      date: d(-40),
    },
    {
      id: 'e8',
      projectId: 'p4',
      title: 'Agency creative',
      category: 'Labor',
      amount: 4100,
      date: d(-55),
    },
    {
      id: 'e9',
      projectId: 'p3',
      title: 'Vendor workshop travel',
      category: 'Travel',
      amount: 650,
      date: d(-2),
    },
  ];

  const risks: RiskSeed[] = [
    {
      id: 'r1',
      projectId: 'p1',
      kind: 'risk',
      title: 'Content not ready for launch',
      description: 'Marketing copy depends on product decisions still in flux.',
      probability: 'medium',
      impact: 'high',
      status: 'mitigating',
      ownerId: 'm2',
      mitigation:
        'Weekly content check-ins; launch with placeholder for non-critical pages.',
      createdAt: iso,
    },
    {
      id: 'r2',
      projectId: 'p2',
      kind: 'risk',
      title: 'Offline sync complexity underestimated',
      description: 'Conflict resolution may need more time than planned.',
      probability: 'high',
      impact: 'high',
      status: 'open',
      ownerId: 'm4',
      mitigation: 'Timebox spike; consider last-write-wins for v2.',
      createdAt: iso,
    },
    {
      id: 'r3',
      projectId: 'p2',
      kind: 'issue',
      title: 'Android camera crash',
      description: 'Crash reported by 3% of Android 12 users.',
      probability: 'high',
      impact: 'medium',
      status: 'open',
      ownerId: 'm3',
      mitigation: 'Hotfix in progress.',
      createdAt: iso,
    },
    {
      id: 'r4',
      projectId: 'p3',
      kind: 'risk',
      title: 'Vendor lock-in',
      description:
        'Proprietary SQL extensions could make future migration costly.',
      probability: 'low',
      impact: 'medium',
      status: 'open',
      ownerId: 'm2',
      mitigation: 'Stick to ANSI SQL in transformations.',
      createdAt: iso,
    },
    {
      id: 'r5',
      projectId: 'p4',
      kind: 'issue',
      title: 'Ad budget overspend',
      description: 'Spend exceeded plan by 6% in week 3.',
      probability: 'medium',
      impact: 'low',
      status: 'closed',
      ownerId: 'm2',
      mitigation: 'Daily caps applied.',
      createdAt: iso,
    },
  ];

  const activities: ActivitySeed[] = [
    {
      id: 'a1',
      memberId: 'm3',
      projectId: 'p1',
      message: 'moved WEB-3 “Homepage hero & navigation” to In review',
      at: subHours(now, 1).toISOString(),
    },
    {
      id: 'a2',
      memberId: 'm4',
      projectId: 'p2',
      message: 'logged 3h on APP-12 “Local database schema”',
      at: subHours(now, 3).toISOString(),
    },
    {
      id: 'a3',
      memberId: 'm2',
      projectId: 'p3',
      message: 'created risk “Vendor lock-in”',
      at: subHours(now, 6).toISOString(),
    },
    {
      id: 'a4',
      memberId: 'm5',
      projectId: 'p2',
      message: 'commented on APP-14 “Onboarding screens redesign”',
      at: subHours(now, 9).toISOString(),
    },
    {
      id: 'a5',
      memberId: 'm1',
      projectId: 'p2',
      message: 'created project “Mobile App v2”',
      at: subDays(now, 14).toISOString(),
    },
  ];

  return {
    organizations,
    members,
    projects,
    tasks,
    milestones,
    sprints,
    phases,
    timeEntries,
    expenses,
    risks,
    activities,
  };
}
