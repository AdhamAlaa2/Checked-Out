import { requireSeller } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { EmptyState } from "@/components/marketplace/empty-state";

export default async function SalesPage() {
  await requireSeller();
  const supabase = await createClient();
  const { tr } = await getI18n();
  const { data } = await supabase.from("seller_sales").select("*").order("created_at", { ascending: false });
  const rows = data ?? [];
  const gross = rows.reduce((a, r) => a + r.price, 0);
  const net = rows.reduce((a, r) => a + r.seller_net, 0);
  const released = rows.filter((r) => r.escrow_released_at).reduce((a, r) => a + r.seller_net, 0);
  return (
    <>
      <PageHeader title={tr("Sales", "المبيعات")} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={tr("Items sold", "قطع مباعة")} value={rows.length} />
        <StatCard label={tr("Gross sales", "إجمالي المبيعات")} value={formatEGP(gross)} />
        <StatCard label={tr("Your earnings", "أرباحك")} value={formatEGP(net)} hint={tr("After commission", "بعد العمولة")} />
        <StatCard label={tr("Released", "تم الإفراج")} value={formatEGP(released)} hint={`${formatEGP(net - released)} ${tr("pending", "معلّقة")}`} />
      </div>
      {!rows.length ? <EmptyState title={tr("No sales yet", "لا توجد مبيعات بعد")} /> : (
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-start text-xs uppercase tracking-wider text-muted-foreground">
              <tr><th className="p-3">{tr("Item", "القطعة")}</th><th className="p-3">{tr("Order", "الطلب")}</th><th className="p-3">{tr("Price", "السعر")}</th><th className="p-3">{tr("Commission", "العمولة")}</th><th className="p-3">{tr("You earn", "ربحك")}</th><th className="p-3">{tr("Status", "الحالة")}</th></tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-3 font-medium">{r.title}<span className="block text-xs text-muted-foreground">{r.source === "auction" ? tr("Auction", "مزاد") : tr("Fixed price", "سعر ثابت")}</span></td>
                  <td className="p-3 font-mono text-xs">{r.order_code}</td>
                  <td className="p-3 tabular-nums">{formatEGP(r.price)}</td>
                  <td className="p-3 tabular-nums text-muted-foreground" dir="ltr">-{formatEGP(r.seller_commission)}</td>
                  <td className="p-3 font-semibold tabular-nums">{formatEGP(r.seller_net)}</td>
                  <td className="p-3">{r.escrow_released_at ? <StatusBadge status="paid" /> : <StatusBadge status={r.order_status} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
