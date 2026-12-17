import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { daysAgoIso, nowMs } from "@/lib/time";

export default async function AdminAnalytics() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const now = nowMs();
  const since = daysAgoIso(30, now);
  const [orders, users, sellers, live, auctions, pipeline, ledger, tickets, fraud] = await Promise.all([
    supabase.from("orders").select("subtotal, platform_fee, delivery_fee, status, created_at").gte("created_at", since).not("status", "in", "(pending_payment,cancelled)"),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role", "seller"),
    supabase.from("products").select("id", { count: "exact", head: true }).in("status", ["listed", "in_auction"]),
    supabase.from("auctions").select("id", { count: "exact", head: true }).eq("status", "live"),
    supabase.from("item_submissions").select("status"),
    supabase.from("ledger_entries").select("account, amount").like("account", "platform:revenue_%").gte("created_at", since),
    supabase.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "pending_internal"]),
    supabase.from("fraud_flags").select("id", { count: "exact", head: true }).in("status", ["open", "reviewing"]),
  ]);
  const o = orders.data ?? [];
  const gmv = o.reduce((a, r) => a + r.subtotal, 0);
  const revenue: Record<string, number> = {};
  for (const e of ledger.data ?? []) revenue[e.account] = (revenue[e.account] ?? 0) + e.amount;
  const totalRevenue = Object.values(revenue).reduce((a, b) => a + b, 0);
  const pipe: Record<string, number> = {};
  for (const s of pipeline.data ?? []) pipe[s.status] = (pipe[s.status] ?? 0) + 1;

  const byDay = new Map<string, number>();
  for (const r of o) {
    const d = r.created_at.slice(0, 10);
    byDay.set(d, (byDay.get(d) ?? 0) + r.subtotal);
  }
  const days = Array.from({ length: 30 }, (_, i) => daysAgoIso(29 - i, now).slice(0, 10));
  const max = Math.max(1, ...days.map((d) => byDay.get(d) ?? 0));

  return (
    <>
      <PageHeader title="Analytics" description="Last 30 days" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="GMV" value={formatEGP(gmv)} hint={`${o.length} paid orders`} />
        <StatCard label="Net revenue" value={formatEGP(totalRevenue)} hint="Fees + commission + subscriptions + delivery" />
        <StatCard label="Avg. order" value={formatEGP(o.length ? Math.round(gmv / o.length) : 0)} />
        <StatCard label="Live listings" value={live.count ?? 0} hint={`${auctions.count ?? 0} live auctions`} />
        <StatCard label="Users" value={users.count ?? 0} hint={`${sellers.count ?? 0} sellers`} />
        <StatCard label="In inspection" value={(pipe.in_authentication ?? 0) + (pipe.in_quality ?? 0) + (pipe.in_photography ?? 0)} hint={`${pipe.submitted ?? 0} awaiting intake`} />
        <StatCard label="Awaiting seller" value={pipe.assessment_ready ?? 0} />
        <StatCard label="Open tickets / fraud" value={`${tickets.count ?? 0} / ${fraud.count ?? 0}`} />
      </div>

      <section className="mt-8 rounded-2xl border p-5">
        <h2 className="text-sm font-semibold">Daily GMV</h2>
        <div className="mt-4 flex h-40 items-end gap-1" role="img" aria-label="Daily GMV bar chart, last 30 days">
          {days.map((d) => {
            const v = byDay.get(d) ?? 0;
            return <div key={d} title={`${d}: ${formatEGP(v)}`} className="flex-1 rounded-t bg-foreground/80" style={{ height: `${Math.max(2, (v / max) * 100)}%` }} />;
          })}
        </div>
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border p-5">
          <h2 className="text-sm font-semibold">Revenue by stream</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {Object.entries(revenue).map(([k, v]) => (
              <li key={k} className="flex justify-between"><span className="text-muted-foreground">{k.replace("platform:revenue_", "").replace("_", " ")}</span><span className="tabular-nums">{formatEGP(v)}</span></li>
            ))}
            {!Object.keys(revenue).length && <li className="text-muted-foreground">No revenue yet.</li>}
          </ul>
        </div>
        <div className="rounded-2xl border p-5">
          <h2 className="text-sm font-semibold">Submission funnel (all time)</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {Object.entries(pipe).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
              <li key={k} className="flex justify-between"><span className="text-muted-foreground">{k.replace(/_/g, " ")}</span><span className="tabular-nums">{v}</span></li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
