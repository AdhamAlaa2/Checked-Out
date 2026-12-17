import { requireRole } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/types";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

export default async function StaffLayout({ children }: LayoutProps<"/staff">) {
  const session = await requireRole(STAFF_ROLES, "/staff");
  return <WorkspaceShell session={session}>{children}</WorkspaceShell>;
}
