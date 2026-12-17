import Image from "next/image";
import Link from "next/link";
import { requireSeller } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { QualityStars } from "@/components/marketplace/quality-stars";
import { EmptyState } from "@/components/marketplace/empty-state";

export default async function ListingsPage() {
  const session = await requireSeller();
  const supabase = await createClient();
  const { tr } = await getI18n();
  const { data } = await supabase
    .from("products")
    .select("id, slug, sku, title, price, status, listing_type, quality_score, primary_image_url, view_count, wishlist_count, listed_at")
    .eq("seller_id", session.userId)
    .not("status", "in", "(draft,withdrawn)")
    .order("created_at", { ascending: false });
  return (
    <>
      <PageHeader title={tr("Listings", "المعروضات")} description={tr("Prices are set from our assessment. Contact support to request a price change.", "الأسعار محددة من تقييمنا. تواصل مع الدعم لطلب تغيير السعر.")} />
      {!data?.length ? <EmptyState title={tr("No listings yet", "لا توجد معروضات بعد")} /> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.map((p) => (
            <li key={p.id} className="flex gap-4 rounded-2xl border p-3">
              <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                {p.primary_image_url && <Image src={p.primary_image_url} alt="" fill sizes="80px" className="object-cover" />}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <Link href={`/products/${p.slug}`} className="line-clamp-1 font-medium hover:underline">{p.title}</Link>
                <p className="text-xs text-muted-foreground">{p.sku} · {p.view_count} {tr("views", "مشاهدة")} · {p.wishlist_count} {tr("saves", "حفظ")}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-semibold tabular-nums">{formatEGP(p.price)}</span>
                  <StatusBadge status={p.status} />
                </div>
                <QualityStars score={p.quality_score} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
