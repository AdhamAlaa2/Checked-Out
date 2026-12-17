import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { TaskQueue } from "@/components/staff/task-queue";

export default async function AuthQueue() {
  await requireRole(["authenticator"]);
  return (
    <>
      <PageHeader title="Authentication queue" description="Luxury brands are prioritised and require expert sign-off. Inconclusive items are re-queued for a second opinion." />
      <TaskQueue type="authentication" basePath="/staff/authentication" />
    </>
  );
}
