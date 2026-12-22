# PMK API

All paths start with `/api`. Requests and responses are JSON. Field names match the frontend's types in `frontend/src/lib/types.ts`.

- **Sign in** with `POST /auth/login` and send the token as `Authorization: Bearer <token>`.
- **Organizations:** you only ever see your own. A super admin opens one by adding the header `X-Org-Id: <organization id>`.
- **Dates** are `yyyy-MM-dd`; timestamps are ISO 8601. `PATCH` changes only the fields you send.

| Status | Meaning |
| --- | --- |
| 400 | The input is wrong. `message` lists the problems. |
| 401 | Not signed in, or the account was removed or disabled. |
| 403 | Your role doesn't allow this, or your organization is suspended. |
| 404 | It doesn't exist, or you may not see it. |
| 409 | A rule forbids it now: plan limit, email in use, locked phase, sprint already active. `message` says which and can be shown to the user. |

Who may call what: **everyone** signed in, **managers** (project managers, admins, super admins), **admins** (admins, super admins) or **super admins**. Project managers and staff only reach projects they are on.

## Sign-in and people

| Request | Who | What |
| --- | --- | --- |
| `POST /auth/login` | anyone | `{ email, password }` → `{ accessToken, user }` |
| `POST /auth/forgot-password` | anyone | `{ email }`. Emails a link to `FRONTEND_URL/reset-password?token=…`, valid once for 60 minutes. Always 204, whether or not the account exists; at most 3 emails per person per 15 minutes. |
| `POST /auth/reset-password` | anyone | `{ token, password }`. 400 when the link expired or was used. Ends the person's other sessions. |
| `GET /users/me` | everyone | Your account and preferences |
| `PATCH /users/me` | everyone | `name, phone, title, color, preferences { theme, dashboardWidgets, hiddenWidgets, emailReminders }` |
| `POST /users/me/password` | everyone | `{ currentPassword, newPassword }` |
| `GET /users?role=` | everyone | Colleagues. Staff get no contact details. Without an open organization, a super admin gets everyone. |
| `GET /users/:id` | admins | One person |
| `POST /users` | managers | `name, email` and optionally `role, title, color, capacityHours, phone, password, projectIds` (teams to join). Project managers only create `staff`, on projects they are on. Without a password the answer has a `temporaryPassword`, shown once. The login details are emailed unless `sendEmail: false`; `emailed` says whether that worked (null when not asked). |
| `PATCH /users/:id` | admins | The same fields except the password, plus `isActive` |
| `POST /users/:id/reset-password` | managers | Admins for their members, project managers for staff on their projects; not for yourself. Without `password`, makes a `temporaryPassword`; with it, sets that one. Emailed unless `sendEmail: false` → `{ temporaryPassword?, emailed }`. Ends the person's sessions. |
| `DELETE /users/:id` | admins | 409 while the person manages a project |

## Email

| Request | Who | What |
| --- | --- | --- |
| `POST /mail/test` | admins | Sends you a test email → `{ to, provider }`; 503 when email isn't set up or the provider refused |
| `POST /reminders/me` | everyone | Today's reminder for you, now → `{ sent, empty }` |
| `POST /reminders/run` | outside scheduler | `Authorization: Bearer <CRON_SECRET>`. Sends today's reminders to everyone who hasn't had one → `{ sent, failed, nothingToDo }`. 404 without `CRON_SECRET`. |

## Organizations

| Request | Who | What |
| --- | --- | --- |
| `GET /organizations` | super admins | All, with plan limits, usage and admins |
| `POST /organizations` | super admins | `name, plan, currency?, adminName, adminEmail` → also the first admin's `temporaryPassword`, which is emailed to them (`emailed`) |
| `GET /organizations/:id` | super admins | One organization |
| `PATCH /organizations/:id` | super admins | `name, plan, status` (`active` or `suspended`) |
| `GET /organizations/current` | everyone | The open organization |
| `PATCH /organizations/current` | admins | `name, currency, weekStartsOn` |
| `GET /workspace` | everyone | Everything the frontend needs after sign-in, in one request |
| `DELETE /workspace/projects` | admins | "Start empty": deletes all projects, keeps members |

## Projects and tasks

| Request | Who | What |
| --- | --- | --- |
| `GET /projects`, `GET /projects/:id` | everyone | `budget` is null for staff |
| `POST /projects` | managers | Project managers must be the `ownerId` themselves. `name, methodology, startDate, dueDate, ownerId` and optionally `key, description, color, status, wipLimits, memberIds, budget`. Waterfall and hybrid projects get the standard phases. |
| `PATCH /projects/:id` | managers | Only admins may change `ownerId`, the project manager |
| `POST /projects/:id/deletion-request` | project managers | Asks an admin to delete the project: optionally `reason`. The project then has `deletionRequestedAt`, `deletionRequestedById` and `deletionReason`, which staff don't get. |
| `DELETE /projects/:id/deletion-request` | managers | An admin declines, or a project manager withdraws. The project stays. |
| `DELETE /projects/:id` | admins | With everything in it. Also how an admin approves a request. |
| `GET /tasks` | everyone | Filters: `projectId, sprintId, phaseId, assigneeId, status, priority, q` |
| `GET /tasks/:id` | everyone | With subtasks, comments and files (without their contents) |
| `POST /tasks` | managers | `projectId, title` and any other task field |
| `PATCH /tasks/:id` | everyone | Staff: only `status`, only on their own tasks |
| `POST /tasks/:id/move` | everyone | Drag and drop: `{ status, prevId, nextId }`, the neighbors above and below |
| `DELETE /tasks/:id` | managers | |
| `POST /tasks/:id/subtasks` | everyone | `{ title, assigneeId?, dueDate? }`; the assignee must be on the project's team. Staff only on their own tasks. Everything below answers with the whole task. |
| `PATCH /tasks/:id/subtasks/:subtaskId` | everyone | `{ title, done, assigneeId, dueDate }`. The subtask's own assignee may change `done` only. |
| `DELETE /tasks/:id/subtasks/:subtaskId` | everyone | As for adding |
| `POST /tasks/:id/comments` | everyone | Anyone who sees the task. `{ body, parentId? }` as JSON, or a multipart form with `files` (up to 5, 10 MB each). A reply to a reply joins the same thread. |
| `PATCH /tasks/:id/comments/:commentId` | author | `{ body }`; sets `editedAt` |
| `DELETE /tasks/:id/comments/:commentId` | author or managers | With its replies and files |
| `POST /tasks/:id/attachments` | everyone | Multipart `files` (up to 5, 10 MB each). 413 over the size or the plan's storage (Starter 500 MB, Business 5 GB). |
| `GET /tasks/:id/attachments/:attachmentId` | everyone | The file, always as a download |
| `DELETE /tasks/:id/attachments/:attachmentId` | uploader or managers | |
| `POST /tasks/:id/review` | assignee or managers | `{ reviewerId, note? }`: moves the task to Review and emails the reviewer, who must be on the team or an admin, and not the assignee. **Staff can't move tasks to Done; this is their way.** Moving to Review without a reviewer is refused for staff. |
| `POST /tasks/:id/review/approve` | reviewer or managers | `{ note? }`: Done, and the assignee gets an email |
| `POST /tasks/:id/review/changes` | reviewer or managers | `{ note }`: back to In progress, with the note as a comment, and the assignee gets an email |

## Sprints, phases and milestones

Lists take `?projectId=`. Everyone can read them; managers change them.

| Request | What |
| --- | --- |
| `GET`, `POST /sprints`, `PATCH`, `DELETE /sprints/:id` | `projectId, name, goal, startDate, endDate`. Only planned sprints can be deleted. |
| `POST /sprints/:id/start` | One active sprint per project. Starting early moves the dates forward. |
| `POST /sprints/:id/complete` | `{ moveTo }`: a planned sprint for unfinished tasks, or null for the backlog |
| `GET`, `POST /phases`, `PATCH`, `DELETE /phases/:id` | `projectId, name, deliverable, startDate, dueDate` |
| `POST /phases/:id/approve` | Needs every task done and all earlier phases approved |
| `POST /phases/:id/reopen` | Until a later phase has begun |
| `GET`, `POST /milestones`, `PATCH`, `DELETE /milestones/:id` | `projectId, title, description, dueDate, done` |

## Time, budget, risks and activity

| Request | Who | What |
| --- | --- | --- |
| `GET /time-entries` | everyone | Filters: `projectId, memberId, from, to` |
| `POST /time-entries` | everyone | `taskId, date, hours, note?, billable?, memberId?`. Only managers log for others. |
| `DELETE /time-entries/:id` | everyone | Staff: only their own |
| `GET /timer` | everyone | `{ timer }`, null when none is running |
| `POST /timer/start` | everyone | `{ taskId }`. Logs a timer that is already running first. |
| `POST /timer/stop` | everyone | `{ date? }`, your local date → `{ entry }` |
| `GET`, `POST /expenses`, `DELETE /expenses/:id` | managers | `projectId, title, category, amount, date` |
| `GET`, `POST /risks`, `PATCH`, `DELETE /risks/:id` | managers | `projectId, kind, title, description, probability, impact, status, ownerId, mitigation` |
| `GET /activities` | everyone | Filters: `projectId, limit` (at most 200) |
| `GET /health` | anyone | Database check |
