"use client";
import { ActionForm } from "./action-form";
import { SubmitButton } from "./submit-button";
import { Textarea } from "@/components/ui/textarea";
import { replyTicket } from "@/lib/actions/account";
import { useI18n } from "@/i18n/client";

export function ReplyForm({ ticketId, allowInternal = false }: { ticketId: string; allowInternal?: boolean }) {
  const { tr } = useI18n();
  return (
    <ActionForm action={replyTicket} resetOnSuccess successToast={false}>
      <input type="hidden" name="ticketId" value={ticketId} />
      <Textarea name="body" rows={4} placeholder={tr("Write a reply…", "اكتب ردك…")} required />
      <div className="flex items-center justify-between">
        {allowInternal ? (
          <label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" name="internal" /> Internal note (hidden from customer)</label>
        ) : <span />}
        <SubmitButton>{tr("Send", "إرسال")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
