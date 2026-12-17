import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { updateProfile } from "@/lib/actions/account";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { StatusBadge } from "@/components/marketplace/status-badge";

export default async function ProfilePage() {
  const session = await requireSession();
  const p = session.profile;
  const { tr, locale } = await getI18n();
  return (
    <>
      <PageHeader title={tr("Profile", "الملف الشخصي")} description={tr("Your public seller name is shown on listings; email and phone are never shared.", "اسمك العام كبائع يظهر على المعروضات، والبريد والموبايل لا يُشاركان أبداً.")} />
      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <span className="text-muted-foreground">{tr("Roles:", "الأدوار:")}</span>
        {session.roles.map((r) => <StatusBadge key={r} status={r} />)}
        <span className="ms-4 text-muted-foreground">{tr("Identity:", "الهوية:")}</span>
        <StatusBadge status={p?.kyc_status === "verified" ? "approved" : p?.kyc_status ?? "none"} />
      </div>
      <ActionForm action={updateProfile} className="max-w-lg">
        <Field label={tr("Full name", "الاسم بالكامل")} htmlFor="full_name"><Input id="full_name" name="full_name" defaultValue={p?.full_name ?? ""} required /></Field>
        <Field label={tr("Display name (public)", "الاسم المعروض (عام)")} htmlFor="display_name"><Input id="display_name" name="display_name" defaultValue={p?.display_name ?? ""} /></Field>
        <Field label={tr("City", "المدينة")} htmlFor="city"><Input id="city" name="city" defaultValue={p?.city ?? ""} /></Field>
        <Field label={tr("Bio", "نبذة")} htmlFor="bio"><Textarea id="bio" name="bio" maxLength={300} /></Field>
        <Field label={tr("Language", "اللغة")} htmlFor="preferred_locale">
          <NativeSelect id="preferred_locale" name="preferred_locale" defaultValue={locale}>
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </NativeSelect>
        </Field>
        <Field label={tr("Email", "البريد الإلكتروني")} htmlFor="email" hint={tr("Contact support to change your email.", "تواصل مع الدعم لتغيير بريدك.")}><Input id="email" dir="ltr" value={session.email ?? ""} disabled /></Field>
        <SubmitButton>{tr("Save", "حفظ")}</SubmitButton>
      </ActionForm>
    </>
  );
}
