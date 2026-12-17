import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { hasRole, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { claimNextTask } from "@/lib/actions/staff";
import { STAFF_ROLES, type AppRole } from "@/lib/types";
import { hoursSince, nowMs } from "@/lib/time";
import { humanize } from "@/lib/labels";
import { Button } from "@/components/ui/button";

type QueueKey = "intake" | "authentication" | "quality" | "photography" | "packing" | "delivery";

const QUEUES: { key: QueueKey; role: AppRole; title: string; what: string; href: string; claim: boolean }[] = [
  { key: "intake", role: "warehouse", title: "Intake", what: "Items waiting to be received at the studio", href: "/staff/intake", claim: false },
  { key: "authentication", role: "authenticator", title: "Authentication", what: "Items to verify as genuine", href: "/staff/authentication", claim: true },
  { key: "quality", role: "quality_inspector", title: "Quality & measure", what: "Items to grade, measure and price", href: "/staff/quality", claim: true },
  { key: "photography", role: "photographer", title: "Photography", what: "Seller-approved items to photograph", href: "/staff/photography", claim: true },
  { key: "packing", role: "warehouse", title: "Packing", what: "Paid orders and returns to pack", href: "/staff/warehouse", claim: false },
  { key: "delivery", role: "delivery", title: "Delivery", what: "Orders to deliver", href: "/staff/delivery", claim: false },
];

export default async function StaffToday() {
  const session = await requireRole(STAFF_ROLES);
  const supabase = await createClient();
  const now = nowMs();

  const mine = QUEUES.filter((q) => hasRole(session, q.role));
  const [stats, myTasks, tickets] = await Promise.all([
    Promise.all(
      mine.map(async (q) => {
        const { data, count } = await supabase
          .from("staff_tasks")
          .select("created_at, due_at", { count: "exact" })
          .eq("type", q.key)
          .in("status", ["queued", "in_progress"])
          .order("created_at")
          .limit(1);
        const oldest = data?.[0];
        return { ...q, count: count ?? 0, oldestHours: oldest ? hoursSince(oldest.created_at, now) : null, overdue: Boolean(oldest?.due_at && new Date(oldest.due_at).getTime() < now) };
      }),
    ),
    supabase
      .from("staff_tasks")
      .select("id, type, started_at, product:products(id, sku, title)")
      .eq("assigned_to", session.userId)
      .eq("status", "in_progress")
      .order("started_at"),
    hasRole(session, "support")
      ? supabase.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "pending_internal"])
      : Promise.resolve({ count: null }),
  ]);

  const total = stats.reduce((a, s) => a + s.count, 0) + (tickets.count ?? 0);
  const toolFor = (type: string, productId?: string) =>
    type === "authentication" ? `/staff/authentication/${productId}` : type === "quality" ? `/staff/quality/${productId}` : type === "photography" ? `/staff/photography/${productId}` : type === "packing" ? "/staff/warehouse" : type === "delivery" ? "/staff/delivery" : "/staff/intake";
  const rows = (myTasks.data ?? []) as unknown as { id: string; type: string; started_at: string; product: { id: string; sku: string; title: string } | null }[];

  return (
    <div className="max-w-6xl">
      <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
        {new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Good to see you, {session.profile?.full_name?.split(" ")[0] ?? "team"}.</h1>
      <p className="mt-1 text-muted-foreground">{total === 0 ? "All your queues are clear." : `${total} item${total === 1 ? "" : "s"} waiting across your queues.`}</p>

      {rows.length > 0 && (
        <section className="mt-8 rounded-lg border-2 border-foreground p-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest">Continue where you left off</h2>
          <ul className="mt-3 divide-y">
            {rows.map((t) => (
              <li key={t.id}>
                <Link href={toolFor(t.type, t.product?.id)} className="flex items-center justify-between gap-3 py-3 hover:underline">
                  <span><span className="font-medium">{t.product?.title ?? humanize(t.type)}</span> <span className="font-mono text-xs text-muted-foreground">{t.product?.sku}</span></span>
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">{humanize(t.type)} <ArrowRight className="size-4" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((q) => (
          <div key={q.key} className="flex flex-col rounded-lg border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{q.title}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{q.what}</p>
              </div>
              <span className="text-4xl font-semibold tabular-nums">{q.count}</span>
            </div>
            <p className={`mt-3 text-xs ${q.overdue ? "font-medium text-destructive" : "text-muted-foreground"}`}>
              {q.count === 0 ? "Nothing waiting" : `Oldest waiting ${q.oldestHours}h${q.overdue ? " — overdue" : ""}`}
            </p>
            <div className="mt-4 flex gap-2 pt-1">
              {q.claim ? (
                <form action={claimNextTask} className="flex-1">
                  <input type="hidden" name="type" value={q.key} />
                  <Button type="submit" size="lg" className="h-11 w-full" disabled={q.count === 0}>Start next item</Button>
                </form>
              ) : (
                <Link href={q.href} className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/80">
                  Open {q.title.toLowerCase()}
                </Link>
              )}
              <Link href={q.href} className="inline-flex h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted">Queue</Link>
            </div>
          </div>
        ))}
        {hasRole(session, "support") && (
          <div className="flex flex-col rounded-lg border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">Support</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">Customer tickets waiting for a reply</p>
              </div>
              <span className="text-4xl font-semibold tabular-nums">{tickets.count ?? 0}</span>
            </div>
            <Link href="/staff/support" className="mt-auto inline-flex h-11 items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/80">
              Open tickets
            </Link>
          </div>
        )}
      </section>

      <section className="mt-10 rounded-lg bg-muted/50 p-5 text-sm">
        <p className="font-medium">Tip: use the code box at the top</p>
        <p className="mt-1 text-muted-foreground">
          Type or scan any code — a seller&apos;s <span className="font-mono">SUB-</span> reference, a product <span className="font-mono">CO-</span> label,
          an order <span className="font-mono">ORD-</span> or a ticket <span className="font-mono">TKT-</span> — to jump straight to the right screen.
        </p>
      </section>
    </div>
  );
}
