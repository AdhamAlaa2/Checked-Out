import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { EmptyState } from "@/components/marketplace/empty-state";
import { Countdown } from "@/components/marketplace/countdown";

export default async function MyBidsPage() {
  const session = await requireSession();
  const supabase = await createClient();
  const { tr } = await getI18n();
  const { data } = await supabase
    .from("auction_bids")
    .select("id, amount, max_amount, status, created_at, auction:auctions!auction_bids_auction_id_fkey(id, status, current_price, ends_at, leading_bidder_id, product:products(slug, title))")
    .eq("bidder_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  type Row = { id: string; amount: number; max_amount: number; status: string; auction: { id: string; status: string; current_price: number; ends_at: string; leading_bidder_id: string | null; product: { slug: string; title: string } } };
  // one row per auction (latest bid)
  const seen = new Set<string>();
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => (seen.has(r.auction.id) ? false : (seen.add(r.auction.id), true)));

  return (
    <>
      <PageHeader title={tr("My bids", "مزايداتي")} description={tr("Your maximum bid is private. We only bid as much as needed to keep you in the lead.", "الحد الأقصى لمزايدتك سري. نزايد فقط بالقدر اللازم لتبقى في المقدمة.")} />
      {!rows.length ? (
        <EmptyState title={tr("No bids yet", "لا توجد مزايدات بعد")} description={tr("Browse the auction center to find something special.", "تصفّح المزادات لتجد قطعة مميزة.")} />
      ) : (
        <ul className="divide-y rounded-2xl border">
          {rows.map((r) => {
            const leading = r.auction.leading_bidder_id === session.userId && r.auction.status === "live";
            return (
              <li key={r.id} className="grid gap-2 p-4 text-sm sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-6">
                <Link href={`/products/${r.auction.product.slug}`} className="font-medium hover:underline">{r.auction.product.title}</Link>
                <span className="tabular-nums">{tr("Now", "الآن")} {formatEGP(r.auction.current_price)} · {tr("your max", "حدك الأقصى")} {formatEGP(r.max_amount)}</span>
                <span className="flex items-center gap-2">
                  {r.auction.status === "live" ? (
                    <>
                      <StatusBadge status={leading ? "active" : "outbid"} />
                      <Countdown endsAt={r.auction.ends_at} className="tabular-nums text-muted-foreground" />
                    </>
                  ) : (
                    <StatusBadge status={r.status} />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
