import { requireSeller } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { KycForm, PayoutForm } from "./payout-forms";

export default async function PayoutsPage() {
  const session = await requireSeller();
  const supabase = await createClient();
  const { tr } = await getI18n();
  const [{ data: wallet }, { data: payouts }] = await Promise.all([
    supabase.from("wallets").select("available_balance").eq("user_id", session.userId).maybeSingle(),
    supabase.from("payout_requests").select("*").eq("seller_id", session.userId).order("created_at", { ascending: false }),
  ]);
  const kyc = session.profile?.kyc_status ?? "none";
  const balance = wallet?.available_balance ?? 0;

  return (
    <>
      <PageHeader title={tr("Payouts", "السحب")} />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard label={tr("Available to withdraw", "متاح للسحب")} value={formatEGP(balance)} />
        <StatCard label={tr("Paid out", "تم صرفه")} value={formatEGP((payouts ?? []).filter((p) => p.status === "paid").reduce((a, p) => a + p.amount, 0))} />
        <StatCard label={tr("Identity", "الهوية")} value={<StatusBadge status={kyc === "verified" ? "approved" : kyc === "none" ? "requested" : kyc} />} />
      </div>
      <section className="rounded-2xl border p-5">
        <h2 className="mb-4 font-semibold">{kyc === "verified" ? tr("Request a payout", "اطلب سحباً") : tr("Verify your identity", "وثّق هويتك")}</h2>
        {kyc === "verified" ? <PayoutForm max={balance} /> : kyc === "pending" ? (
          <p className="text-sm text-muted-foreground">{tr("Your documents are being reviewed. This usually takes less than 24 hours.", "مستنداتك قيد المراجعة، وعادةً يستغرق ذلك أقل من 24 ساعة.")}</p>
        ) : <KycForm userId={session.userId} />}
      </section>
      <h2 className="mt-10 text-lg font-semibold">{tr("History", "السجل")}</h2>
      <ul className="mt-3 divide-y rounded-2xl border text-sm">
        {(payouts ?? []).map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 p-4">
            <span><span className="font-medium">{p.code}</span> <span className="text-muted-foreground">· {({ instapay: "InstaPay", mobile_wallet: tr("Mobile wallet", "محفظة إلكترونية"), bank_transfer: tr("Bank transfer", "تحويل بنكي") } as Record<string, string>)[p.method] ?? p.method} <span dir="ltr">{p.destination_masked}</span></span></span>
            <span className="tabular-nums">{formatEGP(p.amount)}</span>
            <StatusBadge status={p.status} />
          </li>
        ))}
        {!payouts?.length && <li className="p-4 text-muted-foreground">{tr("No payouts yet.", "لا توجد عمليات سحب بعد.")}</li>}
      </ul>
    </>
  );
}
