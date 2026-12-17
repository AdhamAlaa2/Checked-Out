import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { ReceiveForm } from "./receive-form";

export default async function IntakePage({ searchParams }: PageProps<"/staff/intake">) {
  await requireRole(["warehouse"]);
  const { code } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("item_submissions")
    .select("id, code, title, status, handover_method, pickup_scheduled_for, created_at, seller:profiles!item_submissions_seller_id_fkey(full_name, phone), brand:brands(name), claimed_brand")
    .in("status", ["submitted", "awaiting_dropoff"])
    .order("created_at")
    .limit(200);
  type Row = { id: string; code: string; title: string; status: string; handover_method: string; created_at: string; seller: { full_name: string; phone: string | null } | null; brand: { name: string } | null; claimed_brand: string | null };
  return (
    <>
      <PageHeader title="Intake" description="Scan or type the reference on the seller's bag. Receiving creates the product record and queues authentication." />
      <div className="mb-8 rounded-2xl border p-5"><ReceiveForm defaultCode={typeof code === "string" ? code : ""} /></div>
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr><th className="p-3">Reference</th><th className="p-3">Item</th><th className="p-3">Seller</th><th className="p-3">Handover</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody className="divide-y">
            {((data ?? []) as unknown as Row[]).map((s) => (
              <tr key={s.id}>
                <td className="p-3 font-mono text-xs">{s.code}</td>
                <td className="p-3">{s.title}<span className="block text-xs text-muted-foreground">{s.brand?.name ?? s.claimed_brand}</span></td>
                <td className="p-3">{s.seller?.full_name}<span className="block text-xs text-muted-foreground">{s.seller?.phone}</span></td>
                <td className="p-3 capitalize">{s.handover_method}</td>
                <td className="p-3"><StatusBadge status={s.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
