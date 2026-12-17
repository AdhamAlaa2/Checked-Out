import { requireRole } from "@/lib/auth";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireRole(["admin", "finance", "support"], "/admin");
  return <WorkspaceShell session={session}>{children}</WorkspaceShell>;
}
