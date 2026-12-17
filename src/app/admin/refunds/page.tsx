import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";

export default async function RefundsPage() {
  await requireRole(["admin", "finance", "support"]);
  const supabase = await createClient();
  const { data } = await supabase.from("refunds").select("id, code, amount, destination, status, reason, created_at, order_id, order:orders(code), failure_reason").order("created_at", { ascending: false }).limit(200);
  return (
    <>
      <PageHeader title="Refunds" description="Issue refunds from an order page. Original-method refunds that fail fall back to the customer's wallet automatically." />
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Refund</th><th className="p-3">Order</th><th className="p-3">Amount</th><th className="p-3">To</th><th className="p-3">Reason</th><th className="p-3">Status</th></tr></thead>
          <tbody className="divide-y">
            {(data ?? []).map((r) => (
              <tr key={r.id}>
                <td className="p-3 font-mono text-xs">{r.code}</td>
                <td className="p-3"><Link className="font-mono text-xs underline" href={`/admin/orders/${r.order_id}`}>{(r.order as unknown as { code: string } | null)?.code}</Link></td>
                <td className="p-3 tabular-nums">{formatEGP(r.amount)}</td>
                <td className="p-3">{r.destination.replace("_", " ")}</td>
                <td className="p-3">{r.reason}{r.failure_reason && <span className="block text-xs text-muted-foreground">{r.failure_reason}</span>}</td>
                <td className="p-3"><StatusBadge status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
