import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { CARD_COLUMNS } from "@/lib/queries";
import type { ProductCardData } from "@/lib/types";
import { PageHeader } from "@/components/layout/page-header";
import { ProductGrid } from "@/components/marketplace/product-card";
import { EmptyState } from "@/components/marketplace/empty-state";
import { LinkButton } from "@/components/ui/link-button";

export default async function WishlistPage() {
  const session = await requireSession();
  const supabase = await createClient();
  const { tr } = await getI18n();
  const { data } = await supabase.from("wishlists").select(`product:products(${CARD_COLUMNS})`).eq("user_id", session.userId).order("created_at", { ascending: false });
  const products = ((data ?? []) as unknown as { product: ProductCardData }[]).map((r) => r.product).filter(Boolean);
  return (
    <>
      <PageHeader title={tr("Wishlist", "المفضلة")} description={tr("One-of-a-kind items sell fast — we'll notify you about price drops and auctions.", "القطع الفريدة تُباع بسرعة — سنخبرك بأي تخفيض في السعر أو مزاد.")} />
      {products.length ? <ProductGrid products={products} /> : <EmptyState title={tr("Nothing saved yet", "لم تحفظ أي قطعة بعد")} action={<LinkButton href="/shop">{tr("Explore", "استكشف")}</LinkButton>} />}
    </>
  );
}
