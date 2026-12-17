"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import { usePreserveFormOnError } from "@/hooks/use-preserve-form";
import { signIn } from "@/lib/actions/auth";
import { ResendForm } from "../resend-form";
import { useI18n } from "@/i18n/client";

export function LoginForm({ next }: { next: string }) {
  const { tr, t, m } = useI18n();
  const [state, action] = useActionState(signIn, null);
  const { formRef, capture } = usePreserveFormOnError(state);
  const unconfirmed = state?.data?.unconfirmed;

  return (
    <>
      <form ref={formRef} onSubmit={capture} action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div className="grid gap-1.5">
          <Label htmlFor="email">{tr("Email", "البريد الإلكتروني")}</Label>
          <Input id="email" name="email" type="email" dir="ltr" autoComplete="email" required />
        </div>
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{tr("Password", "كلمة المرور")}</Label>
            <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground">{tr("Forgot password?", "نسيت كلمة المرور؟")}</Link>
          </div>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        {state && !state.ok && <p role="alert" className="text-sm text-destructive">{m(state.message)}</p>}
        <SubmitButton className="h-10 w-full" pendingText={tr("Signing in…", "جارٍ تسجيل الدخول…")}>{t.common.signIn}</SubmitButton>
      </form>
      {unconfirmed && (
        <div className="mt-4 rounded-xl border bg-muted/40 p-4">
          <p className="mb-3 text-sm">{tr("Didn&apos;t get the email? Check your spam folder, or send it again.", "لم يصلك البريد؟ راجع مجلد السبام أو أعد الإرسال.")}</p>
          <ResendForm email={unconfirmed} />
        </div>
      )}
    </>
  );
}
