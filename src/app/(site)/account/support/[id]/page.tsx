import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { TicketThread, type TicketMessage } from "@/components/marketplace/ticket-thread";
import { ReplyForm } from "@/components/forms/reply-form";
import { getI18n } from "@/i18n/server";

export default async function TicketPage({ params }: PageProps<"/account/support/[id]">) {
  const session = await requireSession();
  const { id } = await params;
  const supabase = await createClient();
  const { dl } = await getI18n();
  const { data: ticket } = await supabase.from("support_tickets").select("*").eq("id", id).eq("user_id", session.userId).maybeSingle();
  if (!ticket) notFound();
  const { data: messages } = await supabase.from("ticket_messages").select("*").eq("ticket_id", id).order("created_at");
  return (
    <>
      <PageHeader title={ticket.subject} description={`${ticket.code} · ${ticket.category}`} actions={<StatusBadge status={ticket.status} />} />
      <TicketThread messages={(messages ?? []) as TicketMessage[]} viewerId={session.userId} dateLocale={dl} />
      {!["resolved", "closed"].includes(ticket.status) && <div className="mt-6"><ReplyForm ticketId={ticket.id} /></div>}
    </>
  );
}
