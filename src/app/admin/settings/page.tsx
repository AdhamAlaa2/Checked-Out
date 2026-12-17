import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { updateSetting } from "@/lib/actions/admin";
import { PageHeader } from "@/components/layout/page-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const HELP: Record<string, string> = {
  buyer_fee_bps: "Buyer platform fee in basis points (500 = 5%)",
  seller_commission_bps: "Seller commission in basis points (1000 = 10%; 0 disables)",
  checkout_reservation_minutes: "How long checkout reserves items",
  return_window_hours: "Buyer protection window before escrow releases",
  auction_payment_window_hours: "Reserved for manual auction payments",
  auction_extension_window_sec: "Bids within this many seconds of the end extend the auction",
  auction_extension_sec: "Extension length",
  auction_max_extensions: "Maximum number of extensions",
  min_payout_amount: "Minimum payout in piasters (20000 = 200 EGP)",
  usd_egp_rate: "Reference USD→EGP rate for USD-denominated plans",
};

export default async function SettingsPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase.from("platform_settings").select("key, value, updated_at").order("key");
  return (
    <>
      <PageHeader title="Platform settings" description="Changes apply immediately to new orders, bids and payouts, and are written to the audit log." />
      <ul className="divide-y rounded-2xl border">
        {(data ?? []).map((s) => (
          <li key={s.key} className="grid gap-2 p-4 sm:grid-cols-[1fr_280px] sm:items-center">
            <div><p className="font-mono text-sm">{s.key}</p><p className="text-xs text-muted-foreground">{HELP[s.key]}</p></div>
            <form action={updateSetting} className="flex gap-2">
              <input type="hidden" name="key" value={s.key} />
              <Input name="value" defaultValue={String(s.value)} className="tabular-nums" />
              <Button type="submit" variant="outline">Save</Button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}
