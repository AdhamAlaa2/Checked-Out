import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/layout/page-header";

const LABELS: Record<string, string> = {
  "platform:escrow": "Escrow (owed to sellers / refundable)",
  "platform:gateway_clearing": "Gateway clearing (negative = PSP owes us)",
  "platform:bank_clearing": "Bank clearing (payouts sent)",
  "platform:payouts_pending": "Payouts pending",
  "platform:revenue_buyer_fee": "Revenue — buyer fee (5%)",
  "platform:revenue_commission": "Revenue — seller commission",
  "platform:revenue_subscription": "Revenue — subscriptions",
  "platform:revenue_delivery": "Revenue — delivery fees",
  "platform:promotions": "Promotions (discounts funded)",
};

export default async function FinancePage() {
  await requireRole(["finance"]);
  const supabase = await createClient();
  const [{ data: balances }, { data: recon }, { data: drift }, { data: hooks }, { data: wallets }] = await Promise.all([
    supabase.from("finance_account_balances").select("*"),
    supabase.from("finance_daily_reconciliation").select("*").limit(30),
    supabase.from("finance_wallet_drift").select("*").limit(20),
    supabase.from("payment_webhook_events").select("id, provider, event_type, error, received_at, signature_valid").or("error.not.is.null,signature_valid.eq.false").order("received_at", { ascending: false }).limit(20),
    supabase.from("wallets").select("available_balance, held_balance"),
  ]);
  const walletTotal = (wallets ?? []).reduce((a, w) => a + w.available_balance + w.held_balance, 0);
  const revenue = (balances ?? []).filter((b) => b.account.startsWith("platform:revenue_")).reduce((a, b) => a + Number(b.balance), 0);

  return (
    <>
      <PageHeader title="Finance & reconciliation" description="Double-entry ledger: every transaction sums to zero. Customer wallet balances are liabilities." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total revenue" value={formatEGP(revenue)} />
        <StatCard label="Customer wallets" value={formatEGP(walletTotal)} hint="Liability" />
        <StatCard label="Escrow" value={formatEGP(Number(balances?.find((b) => b.account === "platform:escrow")?.balance ?? 0))} />
        <StatCard label="Wallet drift rows" value={drift?.length ?? 0} hint={drift?.length ? "Investigate immediately" : "Healthy"} />
      </div>
      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold">Ledger accounts</h2>
        <ul className="divide-y rounded-2xl border text-sm">
          {(balances ?? []).map((b) => (
            <li key={b.account} className="flex justify-between gap-3 p-3"><span>{LABELS[b.account] ?? b.account}</span><span className="tabular-nums">{formatEGP(Number(b.balance))}</span></li>
          ))}
        </ul>
      </section>
      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold">Daily gateway reconciliation</h2>
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Day</th><th className="p-3">Provider</th><th className="p-3">Captured</th><th className="p-3">Ledger in</th><th className="p-3">Ledger out (refunds)</th><th className="p-3">Difference</th></tr></thead>
            <tbody className="divide-y">
              {(recon ?? []).map((r, i) => (
                <tr key={i} className={Number(r.difference) !== 0 ? "bg-destructive/5" : ""}>
                  <td className="p-3">{r.day}</td><td className="p-3">{r.provider ?? "—"}</td>
                  <td className="p-3 tabular-nums">{formatEGP(Number(r.captured_amount))} ({r.captured_count})</td>
                  <td className="p-3 tabular-nums">{formatEGP(Number(r.ledger_in))}</td>
                  <td className="p-3 tabular-nums">{formatEGP(Number(r.ledger_out))}</td>
                  <td className="p-3 font-medium tabular-nums">{formatEGP(Number(r.difference))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold">Webhook exceptions</h2>
        <ul className="divide-y rounded-2xl border text-sm">
          {(hooks ?? []).map((h) => <li key={h.id} className="p-3"><span className="font-mono text-xs">{h.provider}/{h.event_type}</span> — {h.signature_valid ? h.error : "INVALID SIGNATURE"} <span className="text-xs text-muted-foreground">{new Date(h.received_at).toLocaleString("en-GB")}</span></li>)}
          {!hooks?.length && <li className="p-3 text-muted-foreground">No exceptions.</li>}
        </ul>
      </section>
    </>
  );
}
