import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { NewTicketForm } from "./new-ticket-form";

export default async function SupportPage({ searchParams }: PageProps<"/account/support">) {
  const session = await requireSession();
  const { order } = await searchParams;
  const supabase = await createClient();
  const { tr } = await getI18n();
  const [{ data: tickets }, { data: orders }] = await Promise.all([
    supabase.from("support_tickets").select("id, code, subject, status, category, updated_at").eq("user_id", session.userId).order("updated_at", { ascending: false }),
    supabase.from("orders").select("id, code").eq("buyer_id", session.userId).order("created_at", { ascending: false }).limit(20),
  ]);
  return (
    <>
      <PageHeader title={tr("Support", "الدعم")} description={tr("Our team replies within 24 hours (2 hours for urgent payment issues).", "فريقنا يرد خلال 24 ساعة (ساعتين لمشاكل الدفع العاجلة).")} />
      {!!tickets?.length && (
        <ul className="mb-8 divide-y rounded-2xl border">
          {tickets.map((t) => (
            <li key={t.id}>
              <Link href={`/account/support/${t.id}`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-muted/50">
                <span><span className="font-medium">{t.subject}</span> <span className="text-muted-foreground">· {t.code}</span></span>
                <StatusBadge status={t.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-2xl border p-5">
        <h2 className="mb-4 font-semibold">{tr("New request", "طلب جديد")}</h2>
        <NewTicketForm orders={orders ?? []} defaultOrder={typeof order === "string" ? order : undefined} />
      </div>
    </>
  );
}
