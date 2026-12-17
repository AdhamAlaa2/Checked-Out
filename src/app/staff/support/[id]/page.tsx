import Link from "next/link";
import { notFound } from "next/navigation";
import { hasRole, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { updateTicket } from "@/lib/actions/staff";
import { formatEGP } from "@/lib/money";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { TicketThread, type TicketMessage } from "@/components/marketplace/ticket-thread";
import { ReplyForm } from "@/components/forms/reply-form";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";

export default async function StaffTicket({ params }: PageProps<"/staff/support/[id]">) {
  const session = await requireRole(["support"]);
  const { id } = await params;
  const supabase = await createClient();
  const { data: t } = await supabase
    .from("support_tickets")
    .select("*, user:profiles!support_tickets_user_id_fkey(full_name, email, phone), order:orders(id, code, status, total)")
    .eq("id", id)
    .maybeSingle();
  if (!t) notFound();
  const { data: messages } = await supabase.from("ticket_messages").select("*").eq("ticket_id", id).order("created_at");
  const user = t.user as { full_name: string; email: string; phone: string | null } | null;
  const order = t.order as { id: string; code: string; status: string; total: number } | null;

  return (
    <>
      <PageHeader title={t.subject} description={`${t.code} · ${t.category} · ${t.priority} priority`} actions={<StatusBadge status={t.status} />} />
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <TicketThread messages={(messages ?? []) as TicketMessage[]} viewerId={session.userId} />
          <ReplyForm ticketId={t.id} allowInternal />
        </div>
        <aside className="space-y-4">
          <div className="rounded-2xl border p-4 text-sm">
            <p className="font-medium">{user?.full_name}</p>
            <p className="text-muted-foreground">{user?.email}<br />{user?.phone}</p>
          </div>
          {order && (
            <div className="rounded-2xl border p-4 text-sm">
              <p className="font-medium">Order {order.code}</p>
              <p className="text-muted-foreground">{formatEGP(order.total)} · <StatusBadge status={order.status} /></p>
              {hasRole(session, "finance", "support") && <Link href={`/admin/orders/${order.id}`} className="mt-2 inline-block underline">Open order / refund</Link>}
            </div>
          )}
          <form action={updateTicket} className="space-y-2 rounded-2xl border p-4">
            <input type="hidden" name="ticketId" value={t.id} />
            <NativeSelect name="status" defaultValue={t.status}>
              {["open", "pending_customer", "pending_internal", "resolved", "closed"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
            </NativeSelect>
            <Button type="submit" className="w-full">Update & assign to me</Button>
          </form>
        </aside>
      </div>
    </>
  );
}
