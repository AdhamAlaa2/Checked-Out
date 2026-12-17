import { notFound } from "next/navigation";
import { hasRole, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { RefundForm } from "./refund-form";

export default async function AdminOrderDetail({ params }: PageProps<"/admin/orders/[id]">) {
  const session = await requireRole(["admin", "support", "finance"]);
  const { id } = await params;
  const supabase = await createClient();
  const { data: o } = await supabase
    .from("orders")
    .select("*, buyer:profiles!orders_buyer_id_fkey(full_name, email, phone), order_items(id, price, seller_commission, seller_net, escrow_released_at, is_cancelled, product:products(sku, title)), shipments(*)")
    .eq("id", id)
    .maybeSingle();
  if (!o) notFound();
  const [{ data: payments }, { data: refunds }, { data: txns }] = await Promise.all([
    supabase.from("payments").select("code, method, provider, amount, status, refunded_amount, created_at").eq("order_id", id),
    supabase.from("refunds").select("code, amount, destination, status, reason, created_at").eq("order_id", id),
    supabase.from("transactions").select("code, type, amount, description, created_at").eq("reference_id", id).order("created_at"),
  ]);
  const buyer = o.buyer as { full_name: string; email: string; phone: string | null };
  const items = o.order_items as { id: string; price: number; seller_commission: number; seller_net: number; escrow_released_at: string | null; is_cancelled: boolean; product: { sku: string; title: string } }[];
  const canRefund = hasRole(session, "finance", "support") && !["pending_payment", "cancelled", "refunded", "completed"].includes(o.status);

  return (
    <>
      <PageHeader title={`Order ${o.code}`} description={`${buyer.full_name} · ${buyer.email} · ${buyer.phone ?? ""}`} actions={<StatusBadge status={o.status} />} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <table className="w-full rounded-2xl border text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Item</th><th className="p-3">Price</th><th className="p-3">Commission</th><th className="p-3">Seller net</th><th className="p-3">Escrow</th></tr></thead>
            <tbody className="divide-y">
              {items.map((i) => (
                <tr key={i.id} className={i.is_cancelled ? "opacity-50" : ""}>
                  <td className="p-3">{i.product.title}<span className="block font-mono text-xs text-muted-foreground">{i.product.sku}</span></td>
                  <td className="p-3 tabular-nums">{formatEGP(i.price)}</td>
                  <td className="p-3 tabular-nums">{formatEGP(i.seller_commission)}</td>
                  <td className="p-3 tabular-nums">{formatEGP(i.seller_net)}</td>
                  <td className="p-3">{i.escrow_released_at ? "Released" : "Held"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <section>
            <h2 className="mb-2 text-sm font-semibold">Payments</h2>
            <ul className="divide-y rounded-2xl border text-sm">{(payments ?? []).map((p) => <li key={p.code} className="flex justify-between gap-2 p-3"><span className="font-mono text-xs">{p.code} · {p.provider}/{p.method}</span><span className="tabular-nums">{formatEGP(p.amount)}</span><StatusBadge status={p.status} /></li>)}</ul>
          </section>
          <section>
            <h2 className="mb-2 text-sm font-semibold">Refunds</h2>
            <ul className="divide-y rounded-2xl border text-sm">{(refunds ?? []).map((r) => <li key={r.code} className="flex justify-between gap-2 p-3"><span>{r.code} · {r.reason}</span><span className="tabular-nums">{formatEGP(r.amount)} → {r.destination}</span><StatusBadge status={r.status} /></li>)}{!refunds?.length && <li className="p-3 text-muted-foreground">None</li>}</ul>
          </section>
          <section>
            <h2 className="mb-2 text-sm font-semibold">Ledger transactions</h2>
            <ul className="divide-y rounded-2xl border text-sm">{(txns ?? []).map((t) => <li key={t.code} className="flex justify-between gap-2 p-3"><span className="font-mono text-xs">{t.code}</span><span>{t.description}</span><span className="tabular-nums">{formatEGP(t.amount)}</span></li>)}</ul>
          </section>
        </div>
        <aside className="space-y-4">
          <div className="rounded-2xl border p-4 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatEGP(o.subtotal)}</span></div>
            <div className="flex justify-between"><span>Buyer fee</span><span>{formatEGP(o.platform_fee)}</span></div>
            <div className="flex justify-between"><span>Delivery</span><span>{formatEGP(o.delivery_fee)}</span></div>
            <div className="mt-2 flex justify-between border-t pt-2 font-semibold"><span>Total</span><span>{formatEGP(o.total)}</span></div>
          </div>
          {canRefund && <div className="rounded-2xl border p-4"><h2 className="mb-3 text-sm font-semibold">Refund</h2><RefundForm orderId={o.id} /></div>}
        </aside>
      </div>
    </>
  );
}
