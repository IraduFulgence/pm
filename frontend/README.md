# PMK — Project Management System

Responsive project management frontend built with **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4**.
Task movement uses drag-and-drop widgets powered by **dnd-kit** (mouse, touch and keyboard).

> Data currently lives in the browser (`localStorage`) and is seeded with a demo workspace on first run.
> The store in `src/store/useStore.ts` is the single place to swap for a real API later.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start   # production
npm run lint
```

## Modules

| Module | Route | What it does |
| --- | --- | --- |
| Dashboard | `/` | Widgets (stats, my tasks, status chart, deadlines, project progress, workload, risks, activity). **Drag widgets by the handle to rearrange**, hide/show via *Customize*. |
| Projects | `/projects`, `/projects/[id]` | Project cards with progress; project page with Overview, Board, List, Timeline, Milestones, Budget and Risks tabs. |
| Board (Kanban) | `/board` | **Drag cards between Backlog → To do → In progress → In review → Done** and reorder within a column. Filters by project, assignee, priority, text. |
| Tasks | `/tasks` | Sortable list, grouped by status or flat; quick complete toggle. |
| Calendar | `/calendar` | Month view of due dates and milestones. **Drag a task onto another day to reschedule.** |
| Timeline (Gantt) | `/timeline` | **Drag bars to move tasks; drag the right edge to change the due date.** Day/week/month zoom, milestones, today line. |
| Milestones | `/milestones` | Key dates with progress from linked tasks. |
| Team | `/team` | Members, roles, capacity and current workload. |
| Time tracking | `/time` | Weekly timesheet, live timer (also in the top bar and task drawer), manual logging, billable hours. |
| Budget | `/budget` | Budget vs spend per project, spend by category, expense ledger. |
| Risks & issues | `/risks` | Register scored by probability × impact, with a risk matrix and mitigation plans. |
| Reports | `/reports` | Project health, weekly throughput, open work by priority, team performance, CSV export. |
| Activity | `/activity` | Workspace activity feed. |
| Settings | `/settings` | Workspace name, user switcher, currency, week start, light/dark/system theme, JSON export/import, reset demo data. |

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
