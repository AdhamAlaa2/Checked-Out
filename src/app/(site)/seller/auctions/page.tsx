import Link from "next/link";
import { requireSeller } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Countdown } from "@/components/marketplace/countdown";
import { EmptyState } from "@/components/marketplace/empty-state";

export default async function SellerAuctionsPage() {
  const session = await requireSeller();
  const supabase = await createClient();
  const { tr, dl } = await getI18n();
  const { data } = await supabase
    .from("auctions")
    .select("id, status, start_price, reserve_price, current_price, bid_count, bidder_count, ends_at, extension_count, winning_amount, product:products(slug, title)")
    .eq("seller_id", session.userId)
    .order("created_at", { ascending: false });
  return (
    <>
      <PageHeader title={tr("Auctions", "المزادات")} description={tr("Bidders' funds are held while they lead. Winners are charged automatically when the auction ends.", "أموال المزايد تُحجز طالما هو في المقدمة، ويُخصم من الفائز تلقائياً عند انتهاء المزاد.")} />
      {!data?.length ? <EmptyState title={tr("No auctions yet", "لا توجد مزادات بعد")} description={tr("Choose 'Auction' when approving an assessment.", "اختر «مزاد» عند الموافقة على التقييم.")} /> : (
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-start text-xs uppercase tracking-wider text-muted-foreground">
              <tr><th className="p-3">{tr("Item", "القطعة")}</th><th className="p-3">{tr("Start / reserve", "البداية / الحد الأدنى")}</th><th className="p-3">{tr("Current", "الحالي")}</th><th className="p-3">{tr("Bids", "المزايدات")}</th><th className="p-3">{tr("Ends", "ينتهي")}</th><th className="p-3">{tr("Status", "الحالة")}</th></tr>
            </thead>
            <tbody className="divide-y">
              {data.map((a) => {
                const p = a.product as unknown as { slug: string; title: string };
                return (
                  <tr key={a.id}>
                    <td className="p-3"><Link href={`/products/${p.slug}`} className="font-medium hover:underline">{p.title}</Link></td>
                    <td className="p-3 tabular-nums">{formatEGP(a.start_price)}{a.reserve_price ? ` / ${formatEGP(a.reserve_price)}` : ""}</td>
                    <td className="p-3 font-semibold tabular-nums">{formatEGP(a.winning_amount ?? a.current_price)}</td>
                    <td className="p-3 tabular-nums">{a.bid_count} ({a.bidder_count})</td>
                    <td className="p-3">{a.status === "live" ? <Countdown endsAt={a.ends_at} className="tabular-nums" /> : new Date(a.ends_at).toLocaleDateString(dl)}{a.extension_count > 0 && <span className="block text-xs text-muted-foreground">+{a.extension_count} {tr("ext.", "تمديد")}</span>}</td>
                    <td className="p-3"><StatusBadge status={a.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
