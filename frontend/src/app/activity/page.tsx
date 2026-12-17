"use client";

import { format, isToday, isYesterday } from "date-fns";
import { Avatar, Card, Empty, PageHeader, Select } from "@/components/ui";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export default function ActivityPage() {
  const s = useStore();
  const { projectFilter, setProjectFilter } = useUI();
  const list = s.activities.filter((a) => projectFilter === "all" || a.projectId === projectFilter);

  const groups = new Map<string, typeof list>();
  list.forEach((a) => {
    const d = new Date(a.at);
    const key = isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, "EEEE, MMM d");
    groups.set(key, [...(groups.get(key) ?? []), a]);
  });

  return (
    <>
      <PageHeader
        title="Activity"
        subtitle="Everything that happened in the workspace."
        actions={
          <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="w-48">
            <option value="all">All projects</option>
            {s.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        }
      />
      {!list.length && <Empty title="No activity yet" hint="Create tasks, move them across the board or log time to see activity here." />}
      <div className="space-y-5">
        {[...groups.entries()].map(([day, items]) => (
          <section key={day}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{day}</h2>
            <Card className="divide-y divide-line">
              {items.map((a) => {
                const m = s.members.find((x) => x.id === a.memberId);
                const p = s.projects.find((x) => x.id === a.projectId);
                return (
                  <div key={a.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <Avatar member={m} size={28} />
                    <div className="min-w-0 flex-1">
                      <p>
                        <span className="font-medium">{m?.name ?? "Platform or former member"}</span> <span className="text-muted">{a.message}</span>
                      </p>
                      {p && (
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
                          {p.name}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-xs text-muted">{format(new Date(a.at), "HH:mm")}</span>
                  </div>
                );
              })}
            </Card>
          </section>
        ))}
      </div>
    </>
  );
}
