import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { TaskQueue } from "@/components/staff/task-queue";

export default async function PhotoQueue() {
  await requireRole(["photographer"]);
  return (
    <>
      <PageHeader title="Photography queue" description="Items the seller has approved. Minimum 3 photos (6 for Premium sellers): front, back, label, plus close-ups of every recorded flaw. Finishing puts the item on sale." />
      <TaskQueue type="photography" basePath="/staff/photography" />
    </>
  );
}
