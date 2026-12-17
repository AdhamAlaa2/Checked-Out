import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { EmptyState } from "@/components/marketplace/empty-state";
import { LinkButton } from "@/components/ui/link-button";

export default async function OrdersPage() {
  const session = await requireSession();
  const supabase = await createClient();
  const { tr, dl } = await getI18n();
  const { data: orders } = await supabase
    .from("orders")
    .select("id, code, status, total, source, created_at, order_items(product:products(title, primary_image_url))")
    .eq("buyer_id", session.userId)
    .order("created_at", { ascending: false });

  return (
    <>
      <PageHeader title={tr("Orders", "الطلبات")} />
      {!orders?.length ? (
        <EmptyState title={tr("No orders yet", "لا توجد طلبات بعد")} action={<LinkButton href="/shop">{tr("Shop now", "تسوّق الآن")}</LinkButton>} />
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => {
            const items = (o.order_items ?? []) as unknown as { product: { title: string } }[];
            return (
              <li key={o.id}>
                <Link href={`/account/orders/${o.id}`} className="block rounded-2xl border p-4 hover:border-foreground">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{o.code}{o.source === "auction" && <span className="ms-2 text-xs text-muted-foreground">{tr("Auction win", "فوز بمزاد")}</span>}</span>
                    <StatusBadge status={o.status} />
                  </div>
                  <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{items.map((i) => i.product?.title).join(", ")}</p>
                  <div className="mt-2 flex justify-between text-sm">
                    <span className="text-muted-foreground">{new Date(o.created_at).toLocaleDateString(dl, { dateStyle: "medium" })}</span>
                    <span className="font-semibold tabular-nums">{formatEGP(o.total)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
