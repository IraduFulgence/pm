import { addDays, subDays, subHours } from "date-fns";
import type {
  Activity,
  Expense,
  Member,
  Milestone,
  Priority,
  Project,
  Risk,
  Task,
  TaskStatus,
  TimeEntry,
} from "./types";
import { toISODate } from "./utils";

export interface SeedData {
  members: Member[];
  projects: Project[];
  tasks: Task[];
  milestones: Milestone[];
  timeEntries: TimeEntry[];
  expenses: Expense[];
  risks: Risk[];
  activities: Activity[];
  nextTaskNumber: number;
}

/** Demo workspace, generated relative to "now" so dates always look current. */
export function createSeed(now = new Date()): SeedData {
  const d = (offset: number) => toISODate(addDays(now, offset));
  const iso = now.toISOString();

  const members: Member[] = [
    { id: "m1", name: "Amina Koval", email: "amina@pmk.dev", role: "Admin", title: "Head of Delivery", color: "#6366f1", capacityHours: 40 },
    { id: "m2", name: "Luka Novak", email: "luka@pmk.dev", role: "Project Manager", title: "Project Manager", color: "#0ea5e9", capacityHours: 40 },
    { id: "m3", name: "Sara Horvat", email: "sara@pmk.dev", role: "Member", title: "Frontend Engineer", color: "#10b981", capacityHours: 40 },
    { id: "m4", name: "David Mensah", email: "david@pmk.dev", role: "Member", title: "Backend Engineer", color: "#f59e0b", capacityHours: 40 },
    { id: "m5", name: "Nina Zupan", email: "nina@pmk.dev", role: "Member", title: "Product Designer", color: "#ec4899", capacityHours: 32 },
    { id: "m6", name: "Jon Petek", email: "jon@pmk.dev", role: "Viewer", title: "Client Stakeholder", color: "#8b5cf6", capacityHours: 8 },
  ];

  const projects: Project[] = [
    { id: "p1", name: "Website Redesign", key: "WEB", description: "Refresh the marketing site with a new design system, faster pages and better SEO.", color: "#6366f1", status: "active", startDate: d(-30), dueDate: d(25), ownerId: "m2", memberIds: ["m2", "m3", "m5", "m6"], budget: 24000, createdAt: iso },
    { id: "p2", name: "Mobile App v2", key: "APP", description: "Second major release of the customer mobile app with offline mode and push notifications.", color: "#0ea5e9", status: "active", startDate: d(-14), dueDate: d(60), ownerId: "m1", memberIds: ["m1", "m3", "m4", "m5"], budget: 58000, createdAt: iso },
    { id: "p3", name: "Data Platform Migration", key: "DATA", description: "Move reporting workloads to the new warehouse and retire legacy ETL jobs.", color: "#10b981", status: "planning", startDate: d(10), dueDate: d(95), ownerId: "m4", memberIds: ["m2", "m4"], budget: 40000, createdAt: iso },
    { id: "p4", name: "Q3 Marketing Campaign", key: "MKT", description: "Launch campaign assets, landing pages and analytics for the Q3 product launch.", color: "#f59e0b", status: "completed", startDate: d(-80), dueDate: d(-12), ownerId: "m2", memberIds: ["m2", "m5", "m6"], budget: 12000, createdAt: iso },
  ];

  const milestones: Milestone[] = [
    { id: "ms1", projectId: "p1", title: "Design system approved", description: "", dueDate: d(-5), done: true },
    { id: "ms2", projectId: "p1", title: "Beta site live", description: "", dueDate: d(12), done: false },
    { id: "ms3", projectId: "p1", title: "Public launch", description: "", dueDate: d(25), done: false },
    { id: "ms4", projectId: "p2", title: "Offline mode MVP", description: "", dueDate: d(20), done: false },
    { id: "ms5", projectId: "p2", title: "App store submission", description: "", dueDate: d(55), done: false },
    { id: "ms6", projectId: "p3", title: "Warehouse provisioned", description: "", dueDate: d(30), done: false },
    { id: "ms7", projectId: "p4", title: "Campaign launch", description: "", dueDate: d(-15), done: true },
  ];

  type T = [string, string, TaskStatus, Priority, string | null, number, number, number, string[], string | null];
  // [project, title, status, priority, assignee, startOffset, dueOffset, estimate, labels, milestone]
  const raw: T[] = [
    ["p1", "Audit current site content", "done", "medium", "m2", -30, -24, 6, ["research"], "ms1"],
    ["p1", "Create design tokens & typography scale", "done", "high", "m5", -24, -12, 12, ["design"], "ms1"],
    ["p1", "Homepage hero & navigation", "review", "high", "m3", -10, 2, 10, ["frontend"], "ms2"],
    ["p1", "Pricing page layout", "in_progress", "medium", "m3", -4, 5, 8, ["frontend"], "ms2"],
    ["p1", "Blog template with MDX", "todo", "medium", "m3", 2, 9, 8, ["frontend"], "ms2"],
    ["p1", "Illustration set for features", "in_progress", "low", "m5", -6, 6, 14, ["design"], "ms2"],
    ["p1", "SEO metadata & sitemap", "todo", "high", "m3", 6, 14, 4, ["seo"], "ms3"],
    ["p1", "Stakeholder review session", "todo", "medium", "m6", 10, 11, 2, ["meeting"], "ms3"],
    ["p1", "Accessibility audit (WCAG AA)", "backlog", "high", null, 14, 20, 6, ["qa"], "ms3"],
    ["p1", "Fix broken links from migration", "todo", "urgent", "m3", -3, -1, 3, ["bug"], null],
    ["p2", "Offline sync architecture spike", "done", "high", "m4", -14, -7, 10, ["backend", "research"], "ms4"],
    ["p2", "Local database schema", "in_progress", "high", "m4", -6, 4, 12, ["backend"], "ms4"],
    ["p2", "Push notification service", "todo", "medium", "m4", 4, 18, 16, ["backend"], "ms4"],
    ["p2", "Onboarding screens redesign", "review", "medium", "m5", -8, 1, 10, ["design"], null],
    ["p2", "Implement onboarding flow", "in_progress", "medium", "m3", -2, 8, 12, ["frontend"], null],
    ["p2", "Crash on Android 12 when opening camera", "in_progress", "urgent", "m3", -1, 0, 4, ["bug"], null],
    ["p2", "Settings screen & preferences", "todo", "low", "m3", 8, 16, 8, ["frontend"], null],
    ["p2", "Conflict resolution for offline edits", "backlog", "high", "m4", 18, 30, 20, ["backend"], "ms4"],
    ["p2", "App store screenshots", "backlog", "low", "m5", 40, 50, 6, ["design"], "ms5"],
    ["p2", "Beta testing with 50 users", "backlog", "medium", "m1", 30, 45, 10, ["qa"], "ms5"],
    ["p3", "Inventory legacy ETL jobs", "todo", "high", "m4", 10, 20, 12, ["research"], "ms6"],
    ["p3", "Choose warehouse vendor", "in_progress", "urgent", "m2", -2, 7, 6, ["decision"], "ms6"],
    ["p3", "Define data retention policy", "backlog", "medium", "m2", 20, 30, 4, ["policy"], null],
    ["p3", "Migration runbook", "backlog", "medium", "m4", 30, 45, 8, ["docs"], null],
    ["p4", "Landing page copy", "done", "medium", "m2", -80, -60, 6, ["content"], "ms7"],
    ["p4", "Ad creatives", "done", "high", "m5", -70, -45, 16, ["design"], "ms7"],
    ["p4", "Analytics dashboard setup", "done", "medium", "m2", -50, -30, 6, ["analytics"], "ms7"],
    ["p4", "Post-campaign report", "done", "low", "m2", -20, -12, 4, ["report"], null],
  ];

  const orderBy: Record<string, number> = {};
  const tasks: Task[] = raw.map(([projectId, title, status, priority, assigneeId, s, due, est, labels, milestoneId], i) => {
    orderBy[status] = (orderBy[status] ?? 0) + 1;
    return {
      id: `t${i + 1}`,
      number: i + 1,
      projectId,
      title,
      description: "",
      status,
      priority,
      assigneeId,
      startDate: d(s),
      dueDate: d(due),
      estimateHours: est,
      labels,
      subtasks:
        i % 3 === 0
          ? [
              { id: `st${i}a`, title: "Draft", done: true },
              { id: `st${i}b`, title: "Review with team", done: status === "done" },
              { id: `st${i}c`, title: "Finalize", done: status === "done" },
            ]
          : [],
      comments:
        i % 4 === 1
          ? [{ id: `c${i}`, authorId: "m2", body: "Let's keep this scoped tightly — ping me if it grows.", createdAt: subHours(now, 20 + i).toISOString() }]
          : [],
      milestoneId,
      order: orderBy[status]! * 1000,
      createdAt: subDays(now, 40 - i).toISOString(),
      completedAt: status === "done" ? addDays(now, due).toISOString() : null,
    };
  });

  const timeEntries: TimeEntry[] = [];
  let te = 0;
  tasks
    .filter((t) => t.assigneeId && (t.status === "done" || t.status === "in_progress" || t.status === "review"))
    .forEach((t, i) => {
      for (let k = 0; k < 3; k++) {
        timeEntries.push({
          id: `te${++te}`,
          taskId: t.id,
          memberId: t.assigneeId!,
          date: d(-((i + k * 2) % 12)),
          hours: [1.5, 2, 3, 4][(i + k) % 4]!,
          note: k === 0 ? "Initial work" : k === 1 ? "Iteration" : "Polish & review fixes",
          billable: (i + k) % 3 !== 0,
        });
      }
    });

  const expenses: Expense[] = [
    { id: "e1", projectId: "p1", title: "Design team hours", category: "Labor", amount: 9200, date: d(-20) },
    { id: "e2", projectId: "p1", title: "Stock photography license", category: "Software", amount: 450, date: d(-15) },
    { id: "e3", projectId: "p1", title: "CMS subscription", category: "Software", amount: 1200, date: d(-10) },
    { id: "e4", projectId: "p2", title: "Engineering sprint 1–2", category: "Labor", amount: 18500, date: d(-8) },
    { id: "e5", projectId: "p2", title: "Test devices", category: "Hardware", amount: 2600, date: d(-12) },
    { id: "e6", projectId: "p2", title: "Push provider", category: "Services", amount: 300, date: d(-3) },
    { id: "e7", projectId: "p4", title: "Paid ads", category: "Services", amount: 8400, date: d(-40) },
    { id: "e8", projectId: "p4", title: "Agency creative", category: "Labor", amount: 4100, date: d(-55) },
    { id: "e9", projectId: "p3", title: "Vendor workshop travel", category: "Travel", amount: 650, date: d(-2) },
  ];

  const risks: Risk[] = [
    { id: "r1", projectId: "p1", kind: "risk", title: "Content not ready for launch", description: "Marketing copy depends on product decisions still in flux.", probability: "medium", impact: "high", status: "mitigating", ownerId: "m2", mitigation: "Weekly content check-ins; launch with placeholder for non-critical pages.", createdAt: iso },
    { id: "r2", projectId: "p2", kind: "risk", title: "Offline sync complexity underestimated", description: "Conflict resolution may need more time than planned.", probability: "high", impact: "high", status: "open", ownerId: "m4", mitigation: "Timebox spike; consider last-write-wins for v2.", createdAt: iso },
    { id: "r3", projectId: "p2", kind: "issue", title: "Android camera crash", description: "Crash reported by 3% of Android 12 users.", probability: "high", impact: "medium", status: "open", ownerId: "m3", mitigation: "Hotfix in progress.", createdAt: iso },
    { id: "r4", projectId: "p3", kind: "risk", title: "Vendor lock-in", description: "Proprietary SQL extensions could make future migration costly.", probability: "low", impact: "medium", status: "open", ownerId: "m2", mitigation: "Stick to ANSI SQL in transformations.", createdAt: iso },
    { id: "r5", projectId: "p4", kind: "issue", title: "Ad budget overspend", description: "Spend exceeded plan by 6% in week 3.", probability: "medium", impact: "low", status: "closed", ownerId: "m2", mitigation: "Daily caps applied.", createdAt: iso },
  ];

  const activities: Activity[] = [
    { id: "a1", memberId: "m3", projectId: "p1", message: "moved WEB-3 “Homepage hero & navigation” to In review", at: subHours(now, 1).toISOString() },
    { id: "a2", memberId: "m4", projectId: "p2", message: "logged 3h on APP-12 “Local database schema”", at: subHours(now, 3).toISOString() },
    { id: "a3", memberId: "m2", projectId: "p3", message: "created risk “Vendor lock-in”", at: subHours(now, 6).toISOString() },
    { id: "a4", memberId: "m5", projectId: "p2", message: "commented on APP-14 “Onboarding screens redesign”", at: subHours(now, 9).toISOString() },
    { id: "a5", memberId: "m1", projectId: "p2", message: "created project “Mobile App v2”", at: subDays(now, 14).toISOString() },
  ];

  return { members, projects, tasks, milestones, timeEntries, expenses, risks, activities, nextTaskNumber: tasks.length + 1 };
}
