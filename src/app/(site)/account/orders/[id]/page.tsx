import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { cancelCodOrder, retryOrderPayment } from "@/lib/actions/checkout";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";


export default async function OrderDetail({ params, searchParams }: PageProps<"/account/orders/[id]">) {
  const session = await requireSession();
  const { id } = await params;
  const { placed } = await searchParams;
  const supabase = await createClient();
  const { tr, dl } = await getI18n();
  const TIMELINE = [
    { status: "paid", label: tr("Order confirmed", "تم تأكيد الطلب") },
    { status: "preparing", label: tr("Packed at studio", "تم التغليف") },
    { status: "out_for_delivery", label: tr("Out for delivery", "في الطريق إليك") },
    { status: "delivered", label: tr("Delivered", "تم التسليم") },
  ];
  const { data: order } = await supabase
    .from("orders")
    .select("*, order_items(id, price, product:products(slug, title, size_label, primary_image_url, brand:brands(name))), shipments(tracking_code, status, delivered_at)")
    .eq("id", id)
    .eq("buyer_id", session.userId)
    .maybeSingle();
  if (!order) notFound();
  const items = order.order_items as unknown as { id: string; price: number; product: { slug: string; title: string; size_label: string | null; primary_image_url: string | null; brand: { name: string } | null } }[];
  const shipment = (order.shipments as unknown as { tracking_code: string; status: string } | null) ?? null;
  // Delivered is the last step for the buyer; "completed" only releases the seller's money 72h later.
  const reached = order.status === "completed" ? TIMELINE.length - 1 : TIMELINE.findIndex((t) => t.status === order.status);
  const isCod = order.payment_method === "cod";
  const cashDue = isCod && !order.cod_collected_at && ["paid", "preparing", "out_for_delivery"].includes(order.status);
  const protectionOpen = order.status === "delivered" && order.return_window_ends_at && new Date(order.return_window_ends_at) > new Date();
  const addr = order.shipping_snapshot as { recipient_name?: string; street?: string; district?: string; zone?: string } | null;

  return (
    <>
      {placed && order.status !== "pending_payment" && (
        <div className="mb-6 rounded-2xl bg-success/10 p-4 text-sm font-medium text-success">{tr("Thank you! Your order is confirmed.", "شكراً لك! تم تأكيد طلبك.")}</div>
      )}
      <PageHeader title={`${tr("Order", "طلب")} ${order.code}`} description={new Date(order.created_at).toLocaleString(dl)} actions={<StatusBadge status={order.status === "completed" ? "delivered" : order.status} />} />

      {(order.gift_wrap || order.gift_receipt || order.gift_note) && (
        <p className="mb-6 rounded-2xl bg-live/10 p-4 text-sm">
          <span className="font-semibold text-live">{tr("Gift order", "طلب هدية")}</span>
          {order.gift_wrap && ` · ${tr("Gift wrapped", "مغلّفة كهدية")}`}
          {order.gift_receipt && ` · ${tr("Gift receipt, no price inside", "إيصال هدية بدون سعر")}`}
          {order.gift_note && <span className="mt-1 block text-muted-foreground">“{order.gift_note}”</span>}
        </p>
      )}

      {order.status === "pending_payment" && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-gold p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>{tr("Awaiting payment. Items are reserved until", "في انتظار الدفع. القطع محجوزة حتى")} {new Date(order.payment_due_at).toLocaleTimeString(dl, { timeStyle: "short" })}.</p>
          <form action={retryOrderPayment}><input type="hidden" name="orderId" value={order.id} /><Button type="submit">{tr("Pay now", "ادفع الآن")}</Button></form>
        </div>
      )}

      {cashDue && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-medium">{tr("Cash on delivery", "الدفع عند الاستلام")}:</span>{" "}
            {tr("please have", "جهّز من فضلك")} <strong>{formatEGP(order.total)}</strong> {tr("ready for the courier.", "للمندوب.")}
          </p>
          {["paid", "preparing"].includes(order.status) && (
            <form action={cancelCodOrder}>
              <input type="hidden" name="orderId" value={order.id} />
              <Button type="submit" variant="outline">{tr("Cancel order", "إلغاء الطلب")}</Button>
            </form>
          )}
        </div>
      )}

      {order.status === "cancelled" && (
        <div className="mb-6 rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          {order.cancel_reason?.startsWith("refused_on_delivery")
            ? tr("This order was cancelled because payment was refused on delivery.", "أُلغي هذا الطلب لأن الدفع رُفض عند الاستلام.")
            : order.cancel_reason === "payment_timeout"
              ? tr("This order was cancelled because it wasn't paid in time.", "أُلغي هذا الطلب لأنه لم يُدفع في الوقت المحدد.")
              : tr("This order was cancelled.", "تم إلغاء هذا الطلب.")}
        </div>
      )}

      {!["pending_payment", "cancelled", "refunded"].includes(order.status) && (
        <ol className="mb-8 grid gap-3 sm:grid-cols-4">
          {TIMELINE.map((t, i) => (
            <li key={t.status} className="flex items-center gap-2 text-sm sm:flex-col sm:items-start">
              {i <= reached ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5 text-muted-foreground" />}
              <span className={i <= reached ? "font-medium" : "text-muted-foreground"}>{t.label}</span>
            </li>
          ))}
        </ol>
      )}
      {protectionOpen && (
        <p className="-mt-4 mb-8 text-sm text-muted-foreground">
          {tr("Buyer protection is open until", "حماية المشتري سارية حتى")}{" "}
          {new Date(order.return_window_ends_at!).toLocaleString(dl, { dateStyle: "medium", timeStyle: "short" })}.{" "}
          {tr("Something wrong? Report it before then.", "هل هناك مشكلة؟ أبلغنا قبل ذلك.")}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <ul className="divide-y rounded-2xl border">
          {items.map((it) => (
            <li key={it.id} className="flex gap-4 p-4">
              <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                {it.product.primary_image_url && <Image src={it.product.primary_image_url} alt="" fill sizes="80px" className="object-cover" />}
              </div>
              <div className="flex-1 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{it.product.brand?.name}</p>
                <Link href={`/products/${it.product.slug}`} className="font-medium hover:underline">{it.product.title}</Link>
                {it.product.size_label && <p className="text-muted-foreground">{tr("Size", "المقاس")} {it.product.size_label}</p>}
              </div>
              <p className="text-sm font-semibold tabular-nums">{formatEGP(it.price)}</p>
            </li>
          ))}
        </ul>
        <aside className="space-y-4">
          <div className="rounded-2xl border p-4 text-sm">
            <div className="flex justify-between"><span>{tr("Subtotal", "المجموع")}</span><span className="tabular-nums">{formatEGP(order.subtotal)}</span></div>
            <div className="flex justify-between text-muted-foreground"><span>{tr("Buyer protection", "حماية المشتري")}</span><span className="tabular-nums">{formatEGP(order.platform_fee)}</span></div>
            <div className="flex justify-between text-muted-foreground"><span>{tr("Delivery", "التوصيل")}</span><span className="tabular-nums">{formatEGP(order.delivery_fee)}</span></div>
            {order.discount > 0 && <div className="flex justify-between text-muted-foreground"><span>{tr("Discount", "الخصم")}</span><span dir="ltr">-{formatEGP(order.discount)}</span></div>}
            <div className="mt-2 flex justify-between border-t pt-2 font-semibold"><span>{tr("Total", "الإجمالي")}</span><span className="tabular-nums">{formatEGP(order.total)}</span></div>
          </div>
          {addr && (
            <div className="rounded-2xl border p-4 text-sm">
              <p className="font-medium">{tr("Delivering to", "التوصيل إلى")}</p>
              <p className="text-muted-foreground">{addr.recipient_name}<br />{addr.street}, {addr.district}<br />{addr.zone}</p>
              {shipment && <p className="mt-2 text-xs text-muted-foreground">{tr("Tracking", "رقم التتبع")} {shipment.tracking_code}</p>}
            </div>
          )}
          <LinkButton href={`/account/support?order=${order.id}`} variant="outline" className="w-full">{tr("Report a problem", "الإبلاغ عن مشكلة")}</LinkButton>
        </aside>
      </div>
    </>
  );
}
