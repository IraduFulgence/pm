"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { Button, Empty, PageHeader, Segmented } from "@/components/ui";
import type { ProjectStatus } from "@/lib/types";
import { PROJECT_STATUSES } from "@/lib/utils";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

export default function ProjectsPage() {
  const projects = useStore((s) => s.projects);
  const openProjectModal = useUI((s) => s.openProjectModal);
  const [filter, setFilter] = useState<ProjectStatus | "all">("all");
  const shown = filter === "all" ? projects : projects.filter((p) => p.status === filter);

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={`${projects.length} projects in this workspace`}
        actions={
          <Button variant="primary" onClick={() => openProjectModal()}>
            <Plus size={16} /> New project
          </Button>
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
          hint="Projects group tasks, milestones, budget and risks."
          action={
            <Button variant="primary" onClick={() => openProjectModal()}>
              <Plus size={16} /> New project
            </Button>
          }
        />
      )}
    </>
  );
}
