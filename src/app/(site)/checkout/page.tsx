import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { bpsOf, formatEGP } from "@/lib/money";
import { getDeliveryZones, getSettingNumber } from "@/lib/queries";
import { AddressForm } from "@/components/forms/address-form";
import { CheckoutForm } from "./checkout-form";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getI18n();
  return { title: tr("Checkout", "إتمام الشراء") };
}

export default async function CheckoutPage() {
  const session = await requireSession("/checkout");
  const supabase = await createClient();
  const { tr } = await getI18n();
  const [{ data: cart }, { data: addresses }, { data: wallet }, zones, feeBps] = await Promise.all([
    supabase.from("cart_items").select("product:products(id, title, price, status)").eq("user_id", session.userId),
    supabase.from("shipping_addresses").select("id, recipient_name, district, street, is_default, zone:delivery_zones(id, name, name_ar, fee)").eq("user_id", session.userId),
    supabase.from("wallets").select("available_balance").eq("user_id", session.userId).maybeSingle(),
    getDeliveryZones(),
    getSettingNumber("buyer_fee_bps", 500),
  ]);
  const items = ((cart ?? []) as unknown as { product: { id: string; title: string; price: number; status: string } }[])
    .map((c) => c.product)
    .filter((p) => p?.status === "listed");
  if (!items.length) redirect("/cart");
  const subtotal = items.reduce((s, p) => s + p.price, 0);
  const [{ data: premiumDelivery }, { data: profile }, codMax, codMaxRefusals, premiumBps] = await Promise.all([
    supabase.rpc("premium_delivery_applies", { p_product_ids: items.map((p) => p.id) }),
    supabase.from("profiles").select("cod_refusals").eq("id", session.userId).single(),
    getSettingNumber("cod_max_total", 150000),
    getSettingNumber("cod_max_refusals", 2),
    getSettingNumber("premium_delivery_discount_bps", 5000),
  ]);

  return (
    <div className="container-page grid gap-10 py-8 lg:grid-cols-[1fr_380px]">
      <div>
        <h1 className="font-display text-4xl tracking-tight">{tr("Checkout", "إتمام الشراء")}</h1>
        <div className="mt-8">
          {addresses?.length ? (
            <CheckoutForm
              addresses={addresses as never}
              subtotal={subtotal}
              fee={bpsOf(subtotal, feeBps)}
              walletBalance={wallet?.available_balance ?? 0}
              deliveryDiscountBps={premiumDelivery ? premiumBps : 0}
              codMaxTotal={codMax}
              codBlocked={(profile?.cod_refusals ?? 0) >= codMaxRefusals}
            />
          ) : (
            <p className="mb-4 text-sm text-muted-foreground">{tr("Add a delivery address to continue. We deliver to Cairo, Sheikh Zayed and 6th of October.", "أضف عنوان التوصيل للمتابعة. نوصّل إلى القاهرة والشيخ زايد و6 أكتوبر.")}</p>
          )}
          <details className="mt-8 rounded-2xl border p-5" open={!addresses?.length}>
            <summary className="cursor-pointer text-sm font-medium">{tr("Add a new address", "إضافة عنوان جديد")}</summary>
            <div className="mt-4"><AddressForm zones={zones} /></div>
          </details>
        </div>
      </div>
      <aside className="h-fit rounded-2xl border p-5 lg:sticky lg:top-24">
        <h2 className="font-semibold">{tr("Order summary", "ملخص الطلب")}</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {items.map((p) => (
            <li key={p.id} className="flex justify-between gap-3"><span className="line-clamp-1">{p.title}</span><span className="tabular-nums">{formatEGP(p.price)}</span></li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
