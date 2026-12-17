import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { humanize } from "@/lib/labels";
import { hoursSince } from "@/lib/time";

const COLUMNS = ["submitted", "in_authentication", "in_quality", "assessment_ready", "in_photography", "accepted", "rejected_counterfeit", "rejected_quality", "return_requested"];

export default async function PipelinePage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("item_submissions")
    .select("id, code, title, status, updated_at, seller:profiles!item_submissions_seller_id_fkey(full_name), product:products(id, sku)")
    .in("status", COLUMNS)
    .order("updated_at", { ascending: false })
    .limit(500);
  type Row = { id: string; code: string; title: string; status: string; updated_at: string; seller: { full_name: string } | null; product: { id: string; sku: string } | null };
  const rows = (data ?? []) as unknown as Row[];
  const link = (r: Row) =>
    r.status === "in_authentication" ? `/staff/authentication/${r.product?.id}` : r.status === "in_quality" ? `/staff/quality/${r.product?.id}` : r.status === "in_photography" ? `/staff/photography/${r.product?.id}` : null;
  return (
    <>
      <PageHeader title="Review pipeline" description="Seller approvals, authentication and product review queues at a glance." />
      <div className="flex gap-3 overflow-x-auto pb-4">
        {COLUMNS.map((c) => {
          const items = rows.filter((r) => r.status === c);
          return (
            <section key={c} className="w-64 shrink-0 rounded-2xl bg-muted/40 p-3">
              <h2 className="mb-2 flex justify-between text-xs font-semibold uppercase tracking-wider">{humanize(c)} <span>{items.length}</span></h2>
              <ul className="space-y-2">
                {items.slice(0, 40).map((r) => {
                  const href = link(r);
                  const inner = (
                    <>
                      <p className="line-clamp-2 text-sm font-medium">{r.title}</p>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">{r.product?.sku ?? r.code} · {r.seller?.full_name}</p>
                      <p className="text-[11px] text-muted-foreground">{hoursSince(r.updated_at)}h in stage</p>
                    </>
                  );
                  return <li key={r.id} className="rounded-xl bg-background p-3 shadow-sm">{href ? <Link href={href}>{inner}</Link> : inner}</li>;
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
