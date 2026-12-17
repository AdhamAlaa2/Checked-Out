import type { Metadata } from "next";
import Link from "next/link";
import { Gavel } from "lucide-react";
import { listLiveAuctions } from "@/lib/queries";
import { LiveAuctionCard } from "@/components/marketplace/live-auction-card";
import { EmptyState } from "@/components/marketplace/empty-state";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getI18n();
  return { title: tr("Auction center", "المزادات") };
}

export default async function AuctionsPage({ searchParams }: PageProps<"/auctions">) {
  const { view } = await searchParams;
  const { tr } = await getI18n();
  const endingSoon = view !== "new";
  const auctions = await listLiveAuctions({ newest: !endingSoon });

  return (
    <div className="container-page py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="inline-flex items-center gap-3 font-display text-3xl sm:text-5xl"><span className="live-dot size-3 rounded-full bg-live" aria-hidden />{tr("Live auctions", "مزادات مباشرة")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{tr("Every lot is checked and measured by our team. Bid your maximum and we bid for you, step by step.", "كل قطعة مفحوصة ومقاسة. ضع أقصى مبلغ لك ونزايد نحن نيابةً عنك خطوة بخطوة.")}</p>
        </div>
        <div className="flex gap-2 text-sm">
          <Link href="/auctions" className={`rounded-full px-4 py-2 font-semibold ${endingSoon ? "bg-foreground text-background" : "bg-card hover:bg-muted"}`}>{tr("Ending soon", "تنتهي قريباً")}</Link>
          <Link href="/auctions?view=new" className={`rounded-full px-4 py-2 font-semibold ${!endingSoon ? "bg-foreground text-background" : "bg-card hover:bg-muted"}`}>{tr("Newly listed", "المضافة حديثاً")}</Link>
        </div>
      </div>

      {auctions.length ? (
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {auctions.map((a, i) => (
            <LiveAuctionCard key={a.id} auction={a} priority={i < 4} />
          ))}
        </div>
      ) : (
        <div className="mt-8"><EmptyState icon={Gavel} title={tr("No live auctions right now", "لا توجد مزادات حالياً")} description={tr("New auctions open every week. Save items to your wishlist to get notified.", "مزادات جديدة تفتح كل أسبوع. احفظ القطع في المفضلة ليصلك إشعار.")} /></div>
      )}
    </div>
  );
}
