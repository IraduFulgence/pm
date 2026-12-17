"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { Button, Empty, PageHeader, Segmented } from "@/components/ui";
import type { ProjectStatus } from "@/lib/types";
import { PROJECT_STATUSES } from "@/lib/utils";
import { atLimit, usageLabel } from "@/lib/plans";
import { useOrgUsage, usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export default function ProjectsPage() {
  const projects = useStore((s) => s.projects);
  const { isAdmin } = usePermissions();
  const usage = useOrgUsage();
  const full = atLimit(usage.projects, usage.plan.projects);
  const openProjectModal = useUI((s) => s.openProjectModal);
  const [filter, setFilter] = useState<ProjectStatus | "all">("all");
  const shown = filter === "all" ? projects : projects.filter((p) => p.status === filter);

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={
          isAdmin
            ? `${usageLabel(usage.projects, usage.plan.projects)} projects on the ${usage.plan.label} plan.${full ? " Upgrade the plan to add more." : ""}`
            : `${projects.length} project${projects.length === 1 ? "" : "s"} assigned to you`
        }
        actions={
          isAdmin && (
            <Button variant="primary" disabled={full} onClick={() => openProjectModal()}>
              <Plus size={16} /> New project
            </Button>
          )
        }
      />
      <div className="scroll-thin mb-4 overflow-x-auto">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[{ value: "all" as const, label: "All" }, ...PROJECT_STATUSES.map((s) => ({ value: s.id, label: s.label }))]}
        />
      </div>
      {shown.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      ) : (
        <Empty
          title="No projects here yet"
          hint={isAdmin ? "Projects group tasks, milestones, budget and risks." : "Projects appear here once you are assigned to them."}
          action={
            isAdmin && (
              <Button variant="primary" disabled={full} onClick={() => openProjectModal()}>
                <Plus size={16} /> New project
              </Button>
            )
          }
        />
      )}
    </>
  );
}
