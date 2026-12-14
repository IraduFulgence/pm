"use client";

import { Budget } from "@/components/modules/Budget";
import { PageHeader } from "@/components/ui";

export default function BudgetPage() {
  return (
    <>
      <PageHeader title="Budget" subtitle="Planned budget against recorded expenses, per project and category." />
      <Budget />
    </>
  );
}
