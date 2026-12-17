import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Input } from "@/components/ui/input";

const STATUSES = ["", "pending_payment", "paid", "preparing", "out_for_delivery", "delivered", "completed", "refunded", "cancelled", "disputed"];

export default async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  await requireRole(["admin", "support", "finance"]);
  const { status, q } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("orders").select("id, code, status, source, total, created_at, buyer:profiles!orders_buyer_id_fkey(full_name)").order("created_at", { ascending: false }).limit(100);
  if (typeof status === "string" && status) query = query.eq("status", status);
  if (typeof q === "string" && q) query = query.ilike("code", `%${q.replace(/[%,]/g, "")}%`);
  const { data } = await query;
  return (
    <>
      <PageHeader title="Orders" />
      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Link key={s} href={s ? `/admin/orders?status=${s}` : "/admin/orders"} className={`rounded-full border px-3 py-1 text-xs ${status === s || (!status && !s) ? "border-foreground bg-foreground text-background" : ""}`}>{s ? s.replace(/_/g, " ") : "all"}</Link>
        ))}
        <form className="ml-auto"><Input name="q" placeholder="ORD-…" defaultValue={typeof q === "string" ? q : ""} className="h-7 w-40" /></form>
      </div>
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr><th className="p-3">Order</th><th className="p-3">Buyer</th><th className="p-3">Source</th><th className="p-3">Total</th><th className="p-3">Placed</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody className="divide-y">
            {(data ?? []).map((o) => (
              <tr key={o.id} className="hover:bg-muted/30">
                <td className="p-3"><Link href={`/admin/orders/${o.id}`} className="font-mono text-xs font-medium hover:underline">{o.code}</Link></td>
                <td className="p-3">{(o.buyer as unknown as { full_name: string } | null)?.full_name}</td>
                <td className="p-3 capitalize">{o.source}</td>
                <td className="p-3 tabular-nums">{formatEGP(o.total)}</td>
                <td className="p-3 text-muted-foreground">{new Date(o.created_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</td>
                <td className="p-3"><StatusBadge status={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
