import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { topUpWallet } from "@/lib/actions/account";
import { humanize } from "@/lib/labels";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";

export default async function WalletPage({ searchParams }: PageProps<"/account/wallet">) {
  const session = await requireSession();
  const { topup } = await searchParams;
  const supabase = await createClient();
  const { tr, dl } = await getI18n();
  const { data: wallet } = await supabase.from("wallets").select("id, available_balance, held_balance").eq("user_id", session.userId).maybeSingle();
  const { data: entries } = await supabase
    .from("ledger_entries")
    .select("id, account, amount, created_at, transaction:transactions(type, description, code)")
    .eq("wallet_id", wallet?.id ?? "00000000-0000-0000-0000-000000000000")
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <>
      <PageHeader title={tr("Wallet", "المحفظة")} description={tr("Use your wallet for instant checkout and auction bids. Refunds land here instantly.", "استخدم محفظتك للدفع الفوري والمزايدة. المبالغ المستردة تصل هنا فوراً.")} />
      {topup && <p className="mb-4 rounded-xl bg-success/10 p-3 text-sm text-success">{tr("Top-up received — it may take a few seconds to appear.", "تم استلام الشحن — قد يستغرق ظهوره بضع ثوانٍ.")}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={tr("Available", "المتاح")} value={formatEGP(wallet?.available_balance ?? 0)} />
        <StatCard label={tr("Held for bids", "محجوز للمزايدات")} value={formatEGP(wallet?.held_balance ?? 0)} hint={tr("Released instantly when you're outbid", "يُفك فوراً إذا زايد عليك أحد")} />
        <div className="rounded-xl border p-4">
          <ActionForm action={topUpWallet} className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground" htmlFor="amount">{tr("Top up (EGP)", "شحن المحفظة (ج.م)")}</label>
            <div className="flex gap-2">
              <Input id="amount" name="amount" inputMode="decimal" placeholder="1000" required />
              <SubmitButton>{tr("Add", "إضافة")}</SubmitButton>
            </div>
          </ActionForm>
        </div>
      </div>
      <h2 className="mt-10 text-lg font-semibold">{tr("Activity", "الحركات")}</h2>
      <ul className="mt-3 divide-y rounded-2xl border text-sm">
        {(entries ?? []).map((e) => {
          const tx = e.transaction as unknown as { type: string; description: string | null; code: string };
          return (
            <li key={e.id} className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="font-medium">{tx?.description ?? humanize(tx?.type)}</p>
                <p className="text-xs text-muted-foreground">{tx?.code} · {e.account === "wallet_held" ? tr("Held balance", "رصيد محجوز") : tr("Available", "المتاح")} · {new Date(e.created_at).toLocaleString(dl)}</p>
              </div>
              <span dir="ltr" className={`tabular-nums font-medium ${e.amount > 0 ? "text-success" : ""}`}>{e.amount > 0 ? "+" : ""}{formatEGP(e.amount, true)}</span>
            </li>
          );
        })}
        {!entries?.length && <li className="p-4 text-muted-foreground">{tr("No wallet activity yet.", "لا توجد حركات بعد.")}</li>}
      </ul>
    </>
  );
}
