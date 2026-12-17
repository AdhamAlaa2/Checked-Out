import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";

export default async function SupportQueue({ searchParams }: PageProps<"/staff/support">) {
  await requireRole(["support"]);
  const { status } = await searchParams;
  const filter = typeof status === "string" ? [status] : ["open", "pending_internal", "pending_customer"];
  const supabase = await createClient();
  const { data } = await supabase
    .from("support_tickets")
    .select("id, code, subject, category, priority, status, sla_due_at, created_at, user:profiles!support_tickets_user_id_fkey(full_name)")
    .in("status", filter)
    .order("priority", { ascending: false })
    .order("sla_due_at")
    .limit(200);
  type Row = { id: string; code: string; subject: string; category: string; priority: string; status: string; sla_due_at: string; user: { full_name: string } | null };
  return (
    <>
      <PageHeader title="Support queue" description="Sorted by priority, then SLA deadline." />
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr><th className="p-3">Ticket</th><th className="p-3">Customer</th><th className="p-3">Category</th><th className="p-3">Priority</th><th className="p-3">SLA</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody className="divide-y">
            {((data ?? []) as unknown as Row[]).map((t) => {
              const breached = new Date(t.sla_due_at) < new Date();
              return (
                <tr key={t.id} className="hover:bg-muted/30">
                  <td className="p-3"><Link href={`/staff/support/${t.id}`} className="font-medium hover:underline">{t.subject}</Link><span className="block font-mono text-xs text-muted-foreground">{t.code}</span></td>
                  <td className="p-3">{t.user?.full_name}</td>
                  <td className="p-3 capitalize">{t.category}</td>
                  <td className="p-3 capitalize">{t.priority}</td>
                  <td className={`p-3 ${breached ? "font-medium text-destructive" : "text-muted-foreground"}`}>{breached ? "Breached" : new Date(t.sla_due_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="p-3"><StatusBadge status={t.status} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
