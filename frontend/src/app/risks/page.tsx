"use client";

import { Risks } from "@/components/modules/Risks";
import { PageHeader } from "@/components/ui";

export default function RisksPage() {
  return (
    <>
      <PageHeader title="Risks & issues" subtitle="Risk register scored by probability × impact, plus live issues." />
      <Risks />
    </>
  );
}
