import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { assignTask } from "@/lib/actions/admin";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { hoursSince } from "@/lib/time";

const ROLE_FOR: Record<string, string> = { intake: "warehouse", authentication: "authenticator", quality: "quality_inspector", photography: "photographer", packing: "warehouse", delivery: "delivery", support: "support" };

export default async function StaffAssignment() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const [{ data: tasks }, { data: staff }] = await Promise.all([
    supabase.from("staff_tasks").select("id, type, status, priority, created_at, assigned_to, product:products(sku, title), submission:item_submissions(code), order:orders(code)").in("status", ["queued", "in_progress", "blocked"]).order("priority").order("created_at").limit(300),
    supabase.from("user_roles").select("role, user:profiles!user_roles_user_id_fkey(id, full_name)").neq("role", "buyer").neq("role", "seller"),
  ]);
  const byRole = new Map<string, { id: string; full_name: string }[]>();
  for (const s of (staff ?? []) as unknown as { role: string; user: { id: string; full_name: string } }[]) {
    byRole.set(s.role, [...(byRole.get(s.role) ?? []), s.user]);
  }
  const load = new Map<string, number>();
  for (const t of tasks ?? []) if (t.assigned_to) load.set(t.assigned_to, (load.get(t.assigned_to) ?? 0) + 1);

  return (
    <>
      <PageHeader title="Staff assignment" description="Open work across all queues. Numbers in brackets show each person's current load." />
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Task</th><th className="p-3">Subject</th><th className="p-3">Age</th><th className="p-3">Status</th><th className="p-3">Assign</th></tr></thead>
          <tbody className="divide-y">
            {(tasks ?? []).map((t) => {
              const subject = (t.product as unknown as { sku: string; title: string } | null)?.title ?? (t.order as unknown as { code: string } | null)?.code ?? (t.submission as unknown as { code: string } | null)?.code;
              const people = byRole.get(ROLE_FOR[t.type]) ?? [];
              return (
                <tr key={t.id}>
                  <td className="p-3 capitalize">{t.type} <span className="text-xs text-muted-foreground">P{t.priority}</span></td>
                  <td className="p-3">{subject}</td>
                  <td className="p-3 text-muted-foreground">{hoursSince(t.created_at)}h</td>
                  <td className="p-3"><StatusBadge status={t.status} /></td>
                  <td className="p-3">
                    <form action={assignTask} className="flex gap-1">
                      <input type="hidden" name="taskId" value={t.id} />
                      <NativeSelect name="assignee" defaultValue={t.assigned_to ?? ""} className="h-7 w-44 text-xs">
                        <option value="">Unassigned</option>
                        {people.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({load.get(p.id) ?? 0})</option>)}
                      </NativeSelect>
                      <Button size="xs" variant="outline" type="submit">Save</Button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
