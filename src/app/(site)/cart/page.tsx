import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ShoppingBag, X } from "lucide-react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEGP, bpsOf } from "@/lib/money";
import { getSettingNumber } from "@/lib/queries";
import { removeFromCart } from "@/lib/actions/shop";
import { EmptyState } from "@/components/marketplace/empty-state";
import { LinkButton } from "@/components/ui/link-button";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getI18n();
  return { title: tr("Your bag", "سلتك") };
}

type CartRow = {
  product_id: string;
  product: { id: string; slug: string; title: string; price: number; status: string; size_label: string | null; primary_image_url: string | null; brand: { name: string } | null } | null;
};

export default async function CartPage() {
  const session = await getSession();
  const { tr, t } = await getI18n();
  if (!session) {
    return (
      <div className="container-page py-16">
        <EmptyState icon={ShoppingBag} title={tr("Sign in to see your bag", "سجّل الدخول لترى سلتك")} action={<LinkButton href="/login?next=/cart">{t.common.signIn}</LinkButton>} />
      </div>
    );
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("cart_items")
    .select("product_id, product:products(id, slug, title, price, status, size_label, primary_image_url, brand:brands(name))")
    .eq("user_id", session.userId)
    .order("added_at", { ascending: false });
  const rows = (data ?? []) as unknown as CartRow[];
  const available = rows.filter((r) => r.product?.status === "listed");
  const subtotal = available.reduce((s, r) => s + (r.product?.price ?? 0), 0);
  const feeBps = await getSettingNumber("buyer_fee_bps", 500);

  return (
    <div className="container-page py-8">
      <h1 className="font-display text-4xl tracking-tight">{tr("Your bag", "سلتك")}</h1>
      {rows.length === 0 ? (
        <div className="mt-8"><EmptyState icon={ShoppingBag} title={tr("Your bag is empty", "سلتك فارغة")} action={<LinkButton href="/shop">{tr("Start shopping", "ابدأ التسوق")}</LinkButton>} /></div>
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
          <ul className="divide-y rounded-2xl border">
            {rows.map((r) => {
              const p = r.product;
              const ok = p?.status === "listed";
              return (
                <li key={r.product_id} className="flex gap-4 p-4">
                  <div className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {p?.primary_image_url && <Image src={p.primary_image_url} alt="" fill sizes="96px" className="object-cover" />}
                  </div>
                  <div className="flex flex-1 flex-col">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{p?.brand?.name}</p>
                    <Link href={`/products/${p?.slug}`} className="font-medium hover:underline">{p?.title}</Link>
                    {p?.size_label && <p className="text-sm text-muted-foreground">{tr("Size", "المقاس")} {p.size_label}</p>}
                    {!ok && <p className="mt-1 text-sm text-destructive">{tr("No longer available", "لم تعد متاحة")}</p>}
                    <p className="mt-auto font-semibold tabular-nums">{formatEGP(p?.price)}</p>
                  </div>
                  <form action={removeFromCart}>
                    <input type="hidden" name="productId" value={r.product_id} />
                    <button className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={tr("Remove", "إزالة")}>
                      <X className="size-4" />
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
          <aside className="h-fit space-y-3 rounded-2xl border p-5 lg:sticky lg:top-24">
            <div className="flex justify-between text-sm"><span>{tr(`Subtotal (${available.length} items)`, `المجموع (${available.length} قطعة)`)}</span><span className="tabular-nums">{formatEGP(subtotal)}</span></div>
            <div className="flex justify-between text-sm text-muted-foreground"><span>{tr("Buyer protection", "حماية المشتري")} ({feeBps / 100}%)</span><span className="tabular-nums">{formatEGP(bpsOf(subtotal, feeBps))}</span></div>
            <div className="flex justify-between text-sm text-muted-foreground"><span>{tr("Delivery", "التوصيل")}</span><span>{tr("At checkout", "عند الدفع")}</span></div>
            <LinkButton href="/checkout" size="lg" className={`h-12 w-full ${available.length ? "" : "pointer-events-none opacity-50"}`}>{tr("Checkout", "إتمام الشراء")}</LinkButton>
            <p className="text-xs text-muted-foreground">{tr("Items are one-of-a-kind and reserved for 15 minutes once you check out.", "كل قطعة فريدة وتُحجز لك 15 دقيقة بعد بدء الدفع.")}</p>
          </aside>
        </div>
      )}
    </div>
  );
}
