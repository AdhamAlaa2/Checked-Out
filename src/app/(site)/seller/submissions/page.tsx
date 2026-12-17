import Link from "next/link";
import { requireSeller } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { formatEGP } from "@/lib/money";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { EmptyState } from "@/components/marketplace/empty-state";
import { LinkButton } from "@/components/ui/link-button";

export default async function SubmissionsPage() {
  const session = await requireSeller();
  const supabase = await createClient();
  const { tr, dl } = await getI18n();
  const { data } = await supabase
    .from("item_submissions")
    .select("id, code, title, status, created_at, size_label, expected_price, handover_method, brand:brands(name), claimed_brand")
    .eq("seller_id", session.userId)
    .order("created_at", { ascending: false });
  return (
    <>
      <PageHeader title={tr("Verification tracker", "متابعة الفحص")} actions={<LinkButton href="/seller/submit">{tr("Submit item", "أرسل قطعة")}</LinkButton>} />
      {!data?.length ? (
        <EmptyState title={tr("No items submitted yet", "لم ترسل أي قطعة بعد")} action={<LinkButton href="/seller/submit">{tr("Submit your first item", "أرسل أول قطعة")}</LinkButton>} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-start text-xs uppercase tracking-wider text-muted-foreground">
              <tr><th className="p-3">{tr("Item", "القطعة")}</th><th className="p-3">{tr("Reference", "الرقم المرجعي")}</th><th className="p-3">{tr("Hand-over", "التسليم")}</th><th className="p-3">{tr("Submitted", "تاريخ الإرسال")}</th><th className="p-3">{tr("Status", "الحالة")}</th></tr>
            </thead>
            <tbody className="divide-y">
              {data.map((s) => (
                <tr key={s.id} className="hover:bg-muted/30">
                  <td className="p-3"><Link href={`/seller/submissions/${s.id}`} className="font-medium hover:underline">{s.title}</Link>
                    <span className="block text-xs text-muted-foreground">
                      {[(s.brand as unknown as { name: string } | null)?.name ?? s.claimed_brand, s.size_label && `${tr("Size", "المقاس")} ${s.size_label}`, s.expected_price && `${tr("Hoping for", "السعر المأمول")} ${formatEGP(s.expected_price)}`].filter(Boolean).join(" · ")}
                    </span></td>
                  <td className="p-3 font-mono text-xs">{s.code}</td>
                  <td className="p-3 capitalize text-muted-foreground">{s.handover_method === "pickup" ? tr("Pickup", "استلام من عندك") : tr("Drop-off", "تسليم في الاستوديو")}</td>
                  <td className="p-3 text-muted-foreground">{new Date(s.created_at).toLocaleDateString(dl)}</td>
                  <td className="p-3"><StatusBadge status={s.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
