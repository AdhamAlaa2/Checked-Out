import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { daysSince } from "@/lib/time";

const IN_HOUSE = ["draft", "pending_seller_approval", "listed", "reserved", "in_auction", "sold", "returned"];

export default async function InventoryPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const [{ data: products }, { data: locations }] = await Promise.all([
    supabase.from("products").select("id, sku, title, status, listed_at, created_at, location:inventory_locations(code)").in("status", IN_HOUSE).order("created_at").limit(500),
    supabase.from("inventory_locations").select("id, code, zone, capacity"),
  ]);
  const rows = (products ?? []) as unknown as { id: string; sku: string; title: string; status: string; created_at: string; location: { code: string } | null }[];
  const perLoc = new Map<string, number>();
  for (const p of rows) perLoc.set(p.location?.code ?? "unassigned", (perLoc.get(p.location?.code ?? "unassigned") ?? 0) + 1);
  const aged = rows.filter((p) => daysSince(p.created_at) > 60).length;

  return (
    <>
      <PageHeader title="Inventory" description="Every physical item held in the studio, by bin." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Items on hand" value={rows.length} />
        <StatCard label="Aged > 60 days" value={aged} hint="Consider price review or return" />
        <StatCard label="Sold, awaiting dispatch" value={rows.filter((p) => p.status === "sold").length} />
        <StatCard label="In inspection" value={rows.filter((p) => p.status === "draft").length} />
      </div>
      <div className="mt-6 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {(locations ?? []).map((l) => (
          <div key={l.id} className="rounded-xl border p-3 text-sm">
            <p className="font-mono text-xs">{l.code}</p>
            <p className="text-lg font-semibold tabular-nums">{perLoc.get(l.code) ?? 0}<span className="text-xs font-normal text-muted-foreground"> / {l.capacity ?? "∞"}</span></p>
          </div>
        ))}
      </div>
      <div className="mt-6 overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">SKU</th><th className="p-3">Item</th><th className="p-3">Bin</th><th className="p-3">Days</th><th className="p-3">Status</th></tr></thead>
          <tbody className="divide-y">
            {rows.map((p) => (
              <tr key={p.id}><td className="p-3 font-mono text-xs">{p.sku}</td><td className="p-3">{p.title}</td><td className="p-3 font-mono text-xs">{p.location?.code ?? "—"}</td><td className="p-3 tabular-nums">{daysSince(p.created_at)}</td><td className="p-3"><StatusBadge status={p.status} /></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
