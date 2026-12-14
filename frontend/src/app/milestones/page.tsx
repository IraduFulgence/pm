"use client";

import { Milestones } from "@/components/modules/Milestones";
import { PageHeader } from "@/components/ui";

export default function MilestonesPage() {
  return (
    <>
      <PageHeader title="Milestones" subtitle="Key dates across all projects, with progress from linked tasks." />
      <Milestones />
    </>
  );
}
