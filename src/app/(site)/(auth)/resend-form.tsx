"use client";
import { useActionState } from "react";
import { resendConfirmation } from "@/lib/actions/auth";
import { SubmitButton } from "@/components/forms/submit-button";
import { useI18n } from "@/i18n/client";

export function ResendForm({ email }: { email: string }) {
  const { tr, m } = useI18n();
  const [state, action] = useActionState(resendConfirmation, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="email" value={email} />
      <SubmitButton variant="outline" size="sm" pendingText={tr("Sending…", "جارٍ الإرسال…")}>{tr("Resend confirmation email", "أعد إرسال بريد التأكيد")}</SubmitButton>
      {state?.message && (
        <p role="status" className={state.ok ? "text-sm text-success" : "text-sm text-destructive"}>{m(state.message)}</p>
      )}
    </form>
  );
}
