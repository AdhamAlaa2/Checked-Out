import Link from "next/link";
import { signOut } from "@/lib/actions/auth";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { LinkButton } from "@/components/ui/link-button";
import { Button } from "@/components/ui/button";

export default async function AccountOverview() {
  const session = await requireSession();
  const supabase = await createClient();
  const { tr } = await getI18n();
  const [{ data: wallet }, { data: orders }, { count: wishlist }, { count: bids }] = await Promise.all([
    supabase.from("wallets").select("available_balance, held_balance").eq("user_id", session.userId).maybeSingle(),
    supabase.from("orders").select("id, code, status, total, created_at").eq("buyer_id", session.userId).order("created_at", { ascending: false }).limit(5),
    supabase.from("wishlists").select("product_id", { count: "exact", head: true }).eq("user_id", session.userId),
    supabase.from("auction_bids").select("id", { count: "exact", head: true }).eq("bidder_id", session.userId),
  ]);

  return (
    <>
      <PageHeader
        title={tr(`Hi, ${session.profile?.full_name?.split(" ")[0] ?? "there"}`, `أهلاً ${session.profile?.full_name?.split(" ")[0] ?? ""}`)}
        description={session.email ?? undefined}
        actions={
          <form action={signOut}><Button variant="outline" type="submit">{tr("Sign out", "تسجيل الخروج")}</Button></form>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={tr("Wallet", "المحفظة")} value={formatEGP(wallet?.available_balance ?? 0)} hint={wallet?.held_balance ? tr(`${formatEGP(wallet.held_balance)} held for bids`, `${formatEGP(wallet.held_balance)} محجوزة للمزايدات`) : undefined} />
        <StatCard label={tr("Orders", "الطلبات")} value={orders?.length ?? 0} />
        <StatCard label={tr("Wishlist", "المفضلة")} value={wishlist ?? 0} />
        <StatCard label={tr("Bids placed", "المزايدات")} value={bids ?? 0} />
      </div>
      {!session.isSeller && (
        <div className="mt-6 flex flex-col gap-3 rounded-2xl bg-foreground p-6 text-background sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">{tr("Have pieces you no longer wear?", "عندك قطع لم تعد تلبسها؟")}</p>
            <p className="text-sm text-background/70">{tr("Become a seller for $5/month. We authenticate, photograph and sell for you.", "اشترك كبائع بـ 5$ شهرياً، ونحن نفحص ونصوّر ونبيع لك.")}</p>
          </div>
          <LinkButton href="/seller/subscription" variant="secondary">{tr("Start selling", "ابدأ البيع")}</LinkButton>
        </div>
      )}
      <h2 className="mt-10 text-lg font-semibold">{tr("Recent orders", "أحدث الطلبات")}</h2>
      <ul className="mt-3 divide-y rounded-2xl border">
        {(orders ?? []).map((o) => (
          <li key={o.id}>
            <Link href={`/account/orders/${o.id}`} className="flex items-center justify-between p-4 text-sm hover:bg-muted/50">
              <span className="font-medium">{o.code}</span>
              <StatusBadge status={o.status} />
              <span className="tabular-nums">{formatEGP(o.total)}</span>
            </Link>
          </li>
        ))}
        {!orders?.length && <li className="p-4 text-sm text-muted-foreground">{tr("No orders yet.", "لا توجد طلبات بعد.")}</li>}
      </ul>
    </>
  );
}
