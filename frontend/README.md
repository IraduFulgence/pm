# PMK — Project Management Platform

A platform where organizations rent a space to manage their projects. Responsive frontend built with **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4**.
Task movement uses drag-and-drop widgets powered by **dnd-kit** (mouse, touch and keyboard).

> The data comes from the API in [`../backend`](../backend/API.md). `src/store/useStore.ts` loads it and saves every change;
> `src/lib/api.ts` is the only place that sends requests.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3001 (the API uses 3000)
npm run build && npm start   # production
npm run lint
npm test           # the report calculations
```

## Sign-in and roles

Start the backend first (`npm run seed:demo` there adds demo data). Set `NEXT_PUBLIC_API_URL` when the API isn't at
`http://localhost:3000/api`, and add the frontend's address to the backend's `CORS_ORIGIN`.

Every page needs a signed-in user; `/login` is the only public route. During development it offers one demo account per role.

| Role | Can do |
| --- | --- |
| Super admin (`super_admin`) | Run the platform: create, suspend and open organizations, set plans, manage super admins. |
| Admin (`admin`) | Run one organization: members, projects and settings; choose each project's manager. |
| Project manager (`project_manager`) | Manage tasks, sprints, phases, milestones, budget, risks and team of the projects they are on. Create projects, which they then manage, and staff accounts. Deleting a project needs an admin's approval. |
| Staff (`staff`) | See assigned projects; update status, subtasks, comments and time on their own tasks. |

- The API decides what each user may see and do. `src/lib/permissions.ts` mirrors its rules so the screens only offer what will work.
- Quick edits show at once and are sent in the background. If the API refuses one, the app says why and loads the latest data again.
- New members and admins get a temporary password, shown once. Everyone can change theirs in Settings.

## Organizations

Every member (except super admins) and every project belongs to one organization, and nobody sees another organization's data.
A super admin lands on `/organizations` and opens a workspace from there. Suspending an organization locks its people out without deleting anything.

Plans limit members and projects. The limits are placeholders: change them in `backend/src/organizations/plans.ts`, and in `src/lib/plans.ts` where they are described.

## Ways of working

Each project picks one (`src/lib/methodology.ts`), which decides the tools on its page:

| Method | Tools |
| --- | --- |
| Scrum | Backlog, sprints with goals, story points, sprint board, burndown, velocity. One sprint is active at a time; unfinished work carries over. |
| Kanban | Board with work-in-progress limits, lead time, weekly throughput. Going over a limit warns but doesn't block. |
| Waterfall | Ordered phases with deliverables. Tasks can't start until the previous phase is approved, and a phase can't be approved with open tasks. |
| Hybrid | Phases and sprints together. |

## Modules

| Module | Route | What it does |
| --- | --- | --- |
| Dashboard | `/` | Widgets (stats, my tasks, status chart, deadlines, project progress, workload, risks, activity). **Drag widgets by the handle to rearrange**, hide/show via *Customize*. |
| Projects | `/projects`, `/projects/[id]` | Project cards with progress; project page with Board, Overview, List, Timeline, Milestones, Budget and Risks tabs, plus Backlog, Phases and Insights depending on the method. |
| Board (Kanban) | `/board` | **Drag cards between Backlog → To do → In progress → In review → Done** and reorder within a column. Staff who drag their card to In review or Done choose a reviewer instead. Filters by project, assignee, priority, text. |
| Task details | any task, or a `?task=<id>` link | Fields, subtasks with their own assignee and due date, files, time, and comments with replies and files. Staff send finished work to a reviewer, who approves it (Done) or asks for changes. |
| Tasks | `/tasks` | Sortable list, grouped by status or flat; quick complete toggle. |
| Calendar | `/calendar` | Month view of due dates and milestones. **Drag a task onto another day to reschedule.** |
| Timeline (Gantt) | `/timeline` | **Drag bars to move tasks; drag the right edge to change the due date.** Day/week/month zoom, milestones, today line. |
| Milestones | `/milestones` | Key dates with progress from linked tasks. |
| Team | `/team` | Members, roles, capacity and current workload. Admins add members here, and project managers add staff, which also creates their login, emails it to them and can put them on projects right away. Admins, and project managers for their staff, can email someone new login details or set their password. |
| Time tracking | `/time` | Weekly timesheet, live timer (also in the top bar and task drawer), manual logging, billable hours. |
| Budget | `/budget` | Budget vs spend per project, spend by category, expense ledger. |
| Risks & issues | `/risks` | Register scored by probability × impact, with a risk matrix and mitigation plans. |
| Reports | `/reports` | Project health, staff performance on each project (completed, on time, open, overdue, points, hours), weekly throughput and open work, for one project or all, over a chosen period. **Download as PDF or Excel.** Project managers see the projects they are on. |
| Activity | `/activity` | Workspace activity feed. |
| Sign-in help | `/forgot-password`, `/reset-password` | Emails a link to choose a new password. |
| Sign-in help | `/forgot-password`, `/reset-password` | Emails a link to choose a new password. |
| Settings | `/settings` | Account and sign-out, password, daily task email on or off, test email (admins), organization name, plan usage, currency, week start, light/dark/system theme, JSON export. |

Every task opens in a detail drawer with status chips, fields, subtasks, comments, time logging and a timer. `⌘K` / `Ctrl+K` opens global search.

## Drag-and-drop behaviour

- **Desktop:** click and drag (6px threshold so clicks still open tasks).
- **Phones/tablets:** press and hold a card ~200ms, then drag. Columns scroll horizontally with snap; the board auto-scrolls while dragging. The task drawer also has one-tap status chips.
- **Keyboard:** focus a card, `Space` to pick up, arrow keys to move, `Space` to drop, `Esc` to cancel; `Enter` opens it.

## Responsive layout

- `< lg`: top bar + slide-out menu + bottom navigation with a floating **+** (new task). Modals become bottom sheets, the task drawer goes full-screen, tables collapse into rows.
- `≥ lg`: fixed sidebar with module navigation and active projects.

## Project structure

```
src/
  app/                    # one folder per module (App Router pages)
  components/
    layout/               # AppShell (sidebar, top bar, mobile nav), Providers, search
    tasks/                # KanbanBoard (dnd), TaskCard, TaskDetail drawer, TaskFormModal, TaskTable, filters
    dashboard/Widgets.tsx # dashboard widgets
    modules/              # Gantt, Milestones, Budget, Risks (shared by module pages and project tabs)
    projects/             # ProjectCard, ProjectFormModal
    ui/                   # Button, inputs, Modal, Drawer, Avatar, Badge, Progress, …
  lib/                    # types, utils, demo seed data
  store/                  # zustand stores: data (persisted) and UI state
```

## Next steps

- Backend/API (e.g. Next.js route handlers + Postgres/Prisma) and authentication with role permissions.
- Real-time collaboration, notifications, file attachments, custom workflows/columns per project.
