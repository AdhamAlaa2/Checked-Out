import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { reviewFraudFlag } from "@/lib/actions/admin";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Button } from "@/components/ui/button";

export default async function FraudPage() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("fraud_flags")
    .select("id, rule, severity, score, status, entity_type, entity_id, details, created_at, user:profiles!fraud_flags_user_id_fkey(full_name, email)")
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <>
      <PageHeader title="Fraud detection" description="Rules: counterfeit submissions, shill bidding (shared device/IP with seller), bid velocity, payment amount mismatch. Confirming a high/critical flag suspends the account and freezes the wallet." />
      <ul className="space-y-3">
        {(data ?? []).map((f) => {
          const u = f.user as unknown as { full_name: string; email: string } | null;
          return (
            <li key={f.id} className={`rounded-2xl border p-4 text-sm ${f.severity === "critical" || f.severity === "high" ? "border-destructive/50" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{f.rule.replace(/_/g, " ")} <span className="text-muted-foreground">· {f.entity_type} · score {f.score}</span></p>
                <div className="flex gap-2"><StatusBadge status={f.severity === "critical" || f.severity === "high" ? "disputed" : "requested"} /><StatusBadge status={f.status} /></div>
              </div>
              <p className="mt-1 text-muted-foreground">{u?.full_name} · {u?.email} · {new Date(f.created_at).toLocaleString("en-GB")}</p>
              <pre className="mt-2 overflow-x-auto rounded bg-muted p-2 text-xs">{JSON.stringify(f.details, null, 2)}</pre>
              {["open", "reviewing"].includes(f.status) && (
                <form action={reviewFraudFlag} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={f.id} />
                  <input name="resolution" placeholder="Resolution note" className="h-8 flex-1 rounded-lg border px-2" />
                  <Button type="submit" name="status" value="confirmed" variant="destructive" size="sm">Confirm</Button>
                  <Button type="submit" name="status" value="dismissed" variant="outline" size="sm">Dismiss</Button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
