import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { markPacked } from "@/lib/actions/staff";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/marketplace/empty-state";
import { Button } from "@/components/ui/button";

export default async function WarehousePage() {
  await requireRole(["warehouse"]);
  const supabase = await createClient();
  const [{ data: toPack }, { data: returns }] = await Promise.all([
    supabase
      .from("orders")
      .select("id, code, paid_at, gift_wrap, gift_receipt, gift_note, zone:delivery_zones(name), order_items(product:products(sku, title, location:inventory_locations(code)))")
      .eq("status", "paid")
      .order("paid_at"),
    supabase
      .from("staff_tasks")
      .select("id, notes, created_at, product:products(sku, title), submission:item_submissions(code)")
      .eq("type", "packing")
      .is("order_id", null)
      .in("status", ["queued", "in_progress"]),
  ]);
  type Order = { id: string; code: string; paid_at: string; gift_wrap: boolean; gift_receipt: boolean; gift_note: string | null; zone: { name: string } | null; order_items: { product: { sku: string; title: string; location: { code: string } | null } }[] };
  return (
    <>
      <PageHeader title="Packing" description="Pick each SKU from its bin, check against the condition report, pack in branded packaging, seal." />
      {!toPack?.length ? <EmptyState title="Nothing to pack" /> : (
        <ul className="space-y-3">
          {(toPack as unknown as Order[]).map((o) => (
            <li key={o.id} className="rounded-2xl border p-4">
              <div className="flex items-center justify-between">
                <p className="font-medium">{o.code} <span className="text-sm text-muted-foreground">→ {o.zone?.name}</span></p>
                <form action={markPacked}><input type="hidden" name="orderId" value={o.id} /><Button type="submit" size="sm">Mark packed</Button></form>
              </div>
              {(o.gift_wrap || o.gift_receipt || o.gift_note) && (
                <p className="mt-2 rounded-lg bg-live/10 px-2.5 py-1.5 text-xs font-semibold text-live">
                  Gift{o.gift_wrap ? " · wrap it" : ""}{o.gift_receipt ? " · gift receipt, no price inside" : ""}{o.gift_note ? ` · note: “${o.gift_note}”` : ""}
                </p>
              )}
              <ul className="mt-2 text-sm text-muted-foreground">
                {o.order_items.map((i) => <li key={i.product.sku}><span className="font-mono">{i.product.sku}</span> · {i.product.title} · bin <span className="font-mono">{i.product.location?.code ?? "—"}</span></li>)}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-10 text-lg font-semibold">Returns to sellers</h2>
      <ul className="mt-3 divide-y rounded-2xl border text-sm">
        {((returns ?? []) as unknown as { id: string; notes: string | null; product: { sku: string; title: string } | null; submission: { code: string } | null }[]).map((t) => (
          <li key={t.id} className="p-4"><span className="font-mono">{t.product?.sku ?? t.submission?.code}</span> · {t.product?.title} <span className="text-muted-foreground">— {t.notes}</span></li>
        ))}
        {!returns?.length && <li className="p-4 text-muted-foreground">No returns pending.</li>}
      </ul>
    </>
  );
}
