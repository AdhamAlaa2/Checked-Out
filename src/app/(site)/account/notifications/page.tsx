import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { markAllNotificationsRead } from "@/lib/actions/account";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/marketplace/empty-state";
import { Bell } from "lucide-react";

export default async function NotificationsPage() {
  const session = await requireSession();
  const supabase = await createClient();
  const { tr, dl } = await getI18n();
  const { data } = await supabase.from("notifications").select("*").eq("user_id", session.userId).order("created_at", { ascending: false }).limit(100);
  // Opening this page counts as reading them; the list still highlights what was new.
  if (data?.some((n) => !n.read_at)) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", session.userId).is("read_at", null);
  }
  return (
    <>
      <PageHeader
        title={tr("Notifications", "الإشعارات")}
        actions={<form action={markAllNotificationsRead}><Button variant="outline" type="submit">{tr("Mark all read", "تحديد الكل كمقروء")}</Button></form>}
      />
      {!data?.length ? (
        <EmptyState icon={Bell} title={tr("You're all caught up", "لا جديد حالياً")} />
      ) : (
        <ul className="divide-y rounded-2xl border">
          {data.map((n) => (
            <li key={n.id} className={n.read_at ? "" : "bg-muted/40"}>
              <Link href={n.link ?? "#"} className="flex gap-3 p-4">
                {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-foreground" />}
                <div className="text-sm">
                  <p className="font-medium">{n.title}</p>
                  {n.body && <p className="text-muted-foreground">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString(dl)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
