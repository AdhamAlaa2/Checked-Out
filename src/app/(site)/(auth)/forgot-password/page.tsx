import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { sendPasswordReset } from "@/lib/actions/auth";
import { getI18n } from "@/i18n/server";

export default async function ForgotPasswordPage() {
  const { tr } = await getI18n();
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{tr("Reset your password", "إعادة تعيين كلمة المرور")}</h1>
      <ActionForm action={sendPasswordReset} className="mt-8">
        <Field label={tr("Email", "البريد الإلكتروني")} htmlFor="email">
          <Input id="email" name="email" type="email" dir="ltr" required />
        </Field>
        <SubmitButton className="w-full">{tr("Send reset link", "أرسل رابط إعادة التعيين")}</SubmitButton>
      </ActionForm>
    </div>
  );
}
