import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { cancelAuction } from "@/lib/actions/admin";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Countdown } from "@/components/marketplace/countdown";
import { Button } from "@/components/ui/button";

export default async function AdminAuctions() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("auctions")
    .select("id, status, current_price, reserve_price, bid_count, bidder_count, ends_at, extension_count, product:products(slug, title)")
    .order("status")
    .order("ends_at")
    .limit(200);
  const { data: flags } = await supabase.from("fraud_flags").select("entity_id").eq("entity_type", "bid").in("status", ["open", "reviewing"]);
  const flagged = new Set((flags ?? []).map((f) => f.entity_id));
  return (
    <>
      <PageHeader title="Auction monitoring" description="Flagged auctions have open shill-bidding or velocity alerts." />
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr><th className="p-3">Item</th><th className="p-3">Price</th><th className="p-3">Bids</th><th className="p-3">Ends</th><th className="p-3">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody className="divide-y">
            {(data ?? []).map((a) => {
              const p = a.product as unknown as { slug: string; title: string };
              return (
                <tr key={a.id} className={flagged.has(a.id) ? "bg-destructive/5" : ""}>
                  <td className="p-3"><Link href={`/products/${p.slug}`} className="font-medium hover:underline">{p.title}</Link>{flagged.has(a.id) && <span className="ml-2 text-xs text-destructive">⚑ flagged</span>}</td>
                  <td className="p-3 tabular-nums">{formatEGP(a.current_price)}{a.reserve_price && <span className="block text-xs text-muted-foreground">reserve {formatEGP(a.reserve_price)}</span>}</td>
                  <td className="p-3 tabular-nums">{a.bid_count} / {a.bidder_count}</td>
                  <td className="p-3">{a.status === "live" ? <Countdown endsAt={a.ends_at} className="tabular-nums" /> : "—"}{a.extension_count > 0 && <span className="block text-xs text-muted-foreground">+{a.extension_count}</span>}</td>
                  <td className="p-3"><StatusBadge status={a.status} /></td>
                  <td className="p-3">{a.status === "live" && (
                    <form action={cancelAuction} className="flex gap-1"><input type="hidden" name="auctionId" value={a.id} /><input name="reason" placeholder="Reason" className="h-7 w-28 rounded border px-2 text-xs" required /><Button size="xs" variant="destructive" type="submit">Cancel</Button></form>
                  )}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
