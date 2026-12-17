"use client";

import { Gantt } from "@/components/modules/Gantt";
import { PageHeader, Select } from "@/components/ui";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export default function TimelinePage() {
  const { canManage } = usePermissions();
  const projects = useStore((s) => s.projects);
  const { projectFilter, setProjectFilter } = useUI();
  return (
    <>
      <PageHeader
        title="Timeline"
        subtitle={`Gantt view of scheduled work.${canManage ? " Drag bars to move tasks; drag the right edge to change the due date." : ""}`}
        actions={
          <Select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="w-48">
            <option value="all">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        }
      />
      <Gantt key={projectFilter} projectId={projectFilter === "all" ? undefined : projectFilter} />
    </>
  );
}
