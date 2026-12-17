import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { claimNextTask } from "@/lib/actions/staff";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { EmptyState } from "@/components/marketplace/empty-state";
import { Button } from "@/components/ui/button";
import { hoursSince, nowMs } from "@/lib/time";

type TaskType = "authentication" | "quality" | "photography";

/** FIFO work queue for product-level inspection tasks. */
export async function TaskQueue({ type, basePath }: { type: TaskType; basePath: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("staff_tasks")
    .select("id, status, priority, created_at, due_at, assigned_to, product:products(id, sku, title, brand:brands(name, tier)), assignee:profiles!staff_tasks_assigned_to_fkey(full_name)")
    .eq("type", type)
    .in("status", ["queued", "in_progress"])
    .order("priority")
    .order("created_at")
    .limit(100);
  type Row = { id: string; status: string; priority: number; created_at: string; due_at: string | null; product: { id: string; sku: string; title: string; brand: { name: string; tier: string } | null } | null; assignee: { full_name: string } | null };
  const rows = (data ?? []) as unknown as Row[];
  const now = nowMs();

  return (
    <>
      <form action={claimNextTask} className="mb-4">
        <input type="hidden" name="type" value={type} />
        <Button type="submit" size="lg">Claim next item</Button>
      </form>
      {!rows.length ? <EmptyState title="Queue is empty" description="Nice work — nothing waiting." /> : (
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-start text-xs uppercase tracking-wider text-muted-foreground">
              <tr><th className="p-3">Item</th><th className="p-3">Priority</th><th className="p-3">Waiting</th><th className="p-3">Assignee</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((t) => {
                const overdue = t.due_at && new Date(t.due_at).getTime() < now;
                return (
                  <tr key={t.id} className="hover:bg-muted/30">
                    <td className="p-3">
                      <Link href={`${basePath}/${t.product?.id}`} className="font-medium hover:underline">{t.product?.title}</Link>
                      <span className="block text-xs text-muted-foreground">{t.product?.sku} · {t.product?.brand?.name}{t.product?.brand?.tier === "luxury" ? " · LUXURY" : ""}</span>
                    </td>
                    <td className="p-3">P{t.priority}</td>
                    <td className={`p-3 ${overdue ? "text-destructive" : "text-muted-foreground"}`}>{hoursSince(t.created_at, now)}h</td>
                    <td className="p-3 text-muted-foreground">{t.assignee?.full_name ?? "—"}</td>
                    <td className="p-3"><StatusBadge status={t.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
