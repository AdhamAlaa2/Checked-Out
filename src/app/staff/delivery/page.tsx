import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dispatchShipment, reportCodRefused, reportDeliveryFailure } from "@/lib/actions/staff";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ConfirmDeliveryForm } from "./confirm-form";

type Row = {
  id: string; code: string; status: string; total: number; prepaid_amount: number; payment_method: string;
  gift_wrap: boolean; gift_receipt: boolean; gift_note: string | null;
  shipping_snapshot: { recipient_name?: string; phone?: string; street?: string; district?: string; building?: string; floor?: string; apartment?: string; landmark?: string; zone?: string } | null;
  shipments: { tracking_code: string; status: string; attempts: number } | null;
};

export default async function DeliveryPage({ searchParams }: PageProps<"/staff/delivery">) {
  await requireRole(["delivery"]);
  const { delivered } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("id, code, status, total, prepaid_amount, payment_method, gift_wrap, gift_receipt, gift_note, shipping_snapshot, shipments(tracking_code, status, attempts)")
    .in("status", ["preparing", "out_for_delivery"])
    .order("paid_at");
  const rows = (data ?? []) as unknown as Row[];
  const section = (title: string, list: Row[], out: boolean) => (
    <section className="mt-6">
      <h2 className="mb-3 text-lg font-semibold">{title} ({list.length})</h2>
      <ul className="space-y-3">
        {list.map((o) => {
          const a = o.shipping_snapshot ?? {};
          return (
            <li key={o.id} className="rounded-2xl border p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{o.code} <span className="font-mono text-xs text-muted-foreground">{o.shipments?.tracking_code}</span></p>
                <span className="text-xs text-muted-foreground">{a.zone} · attempt {o.shipments?.attempts ?? 0}</span>
              </div>
              {(o.gift_wrap || o.gift_receipt || o.gift_note) && (
                <p className="mt-2 rounded-lg bg-live/10 px-2.5 py-1.5 text-xs font-semibold text-live">
                  Gift{o.gift_wrap ? " · wrap it" : ""}{o.gift_receipt ? " · gift receipt, no price inside" : ""}{o.gift_note ? ` · note: “${o.gift_note}”` : ""}
                </p>
              )}
              <p className="mt-2">{a.recipient_name} · <a className="underline" href={`tel:${a.phone}`}>{a.phone}</a></p>
              <p className="text-muted-foreground">{a.street}{a.building ? `, bldg ${a.building}` : ""}{a.floor ? `, fl ${a.floor}` : ""}{a.apartment ? `, apt ${a.apartment}` : ""}, {a.district}{a.landmark ? ` (${a.landmark})` : ""}</p>
              {o.payment_method === "cod" ? (
                <p className="mt-1 text-sm font-semibold text-gold">Cash on delivery — collect {formatEGP(o.total)}</p>
              ) : (
                <p className="mt-1 text-xs font-medium text-success">Prepaid — do not collect cash</p>
              )}
              <div className="mt-3 flex flex-wrap items-end gap-3">
                {out ? (
                  <>
                    <ConfirmDeliveryForm orderId={o.id} cashDue={o.payment_method === "cod" ? o.total : null} />
                    <form action={reportDeliveryFailure} className="flex gap-2">
                      <input type="hidden" name="orderId" value={o.id} />
                      <input name="reason" placeholder="Reason" className="h-8 rounded-lg border px-2 text-sm" defaultValue="Customer unavailable" />
                      <Button type="submit" variant="outline">Failed attempt</Button>
                    </form>
                    {o.payment_method === "cod" && (
                      <form action={reportCodRefused} className="flex gap-2">
                        <input type="hidden" name="orderId" value={o.id} />
                        <input name="reason" placeholder="Why? (optional)" className="h-8 rounded-lg border px-2 text-sm" />
                        <Button type="submit" variant="destructive">Customer refused to pay</Button>
                      </form>
                    )}
                  </>
                ) : (
                  <form action={dispatchShipment}><input type="hidden" name="orderId" value={o.id} /><Button type="submit">Pick up & start delivery</Button></form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
  return (
    <>
      <PageHeader title="Deliveries" description="Starting a delivery sends the buyer a 4-digit code. Ask for it at hand-off — never deliver without it." />
      {delivered && <p className="rounded-xl bg-success/10 p-3 text-sm font-medium text-success">Delivery confirmed. The buyer&apos;s 72-hour protection window has started.</p>}
      {section("Out for delivery", rows.filter((r) => r.status === "out_for_delivery"), true)}
      {section("Ready for pickup", rows.filter((r) => r.status === "preparing"), false)}
    </>
  );
}
