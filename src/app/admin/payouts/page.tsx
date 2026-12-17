import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { settlePayout } from "@/lib/actions/admin";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Button } from "@/components/ui/button";

export default async function PayoutsAdmin() {
  await requireRole(["finance"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("payout_requests")
    .select("id, code, amount, method, destination_masked, status, created_at, seller:profiles!payout_requests_seller_id_fkey(full_name, kyc_status, risk_score)")
    .order("status")
    .order("created_at")
    .limit(200);
  return (
    <>
      <PageHeader title="Payout requests" description="Funds are already deducted from the seller's wallet. Mark paid after the bank/InstaPay transfer completes; rejecting returns the funds." />
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Payout</th><th className="p-3">Seller</th><th className="p-3">Amount</th><th className="p-3">Destination</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y">
            {(data ?? []).map((p) => {
              const s = p.seller as unknown as { full_name: string; kyc_status: string; risk_score: number };
              const open = ["requested", "approved", "processing"].includes(p.status);
              return (
                <tr key={p.id}>
                  <td className="p-3 font-mono text-xs">{p.code}<span className="block text-muted-foreground">{new Date(p.created_at).toLocaleDateString("en-GB")}</span></td>
                  <td className="p-3">{s.full_name}<span className={`block text-xs ${s.risk_score > 60 ? "text-destructive" : "text-muted-foreground"}`}>KYC {s.kyc_status} · risk {s.risk_score}</span></td>
                  <td className="p-3 font-semibold tabular-nums">{formatEGP(p.amount)}</td>
                  <td className="p-3">{p.method.replace("_", " ")}<span className="block font-mono text-xs text-muted-foreground">{p.destination_masked}</span></td>
                  <td className="p-3"><StatusBadge status={p.status} /></td>
                  <td className="p-3">{open && (
                    <div className="flex flex-col gap-1">
                      <form action={settlePayout} className="flex gap-1"><input type="hidden" name="payoutId" value={p.id} /><input type="hidden" name="paid" value="1" /><input name="reference" placeholder="Transfer ref" required className="h-7 w-28 rounded border px-2 text-xs" /><Button size="xs" type="submit">Paid</Button></form>
                      <form action={settlePayout} className="flex gap-1"><input type="hidden" name="payoutId" value={p.id} /><input type="hidden" name="paid" value="0" /><input name="reason" placeholder="Reason" required className="h-7 w-28 rounded border px-2 text-xs" /><Button size="xs" variant="outline" type="submit">Reject</Button></form>
                    </div>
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
