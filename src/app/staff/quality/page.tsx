import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { TaskQueue } from "@/components/staff/task-queue";

export default async function QualityQueue() {
  await requireRole(["quality_inspector"]);
  return (
    <>
      <PageHeader title="Quality & measurement queue" description="Grade condition (0–5 in 0.5 steps), measure flat in millimetres, document every flaw, recommend a price." />
      <TaskQueue type="quality" basePath="/staff/quality" />
    </>
  );
}
