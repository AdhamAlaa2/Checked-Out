"use client";
import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/field";
import { FileUploader } from "@/components/forms/file-uploader";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { requestPayout, submitKyc } from "@/lib/actions/seller";
import { useI18n } from "@/i18n/client";

export function PayoutForm({ max }: { max: number }) {
  const { tr } = useI18n();
  return (
    <ActionForm action={requestPayout} resetOnSuccess className="grid gap-4 sm:grid-cols-3">
      <Field label={tr("Amount (EGP)", "المبلغ (ج.م)")} htmlFor="amount" hint={tr(`Available: ${(max / 100).toLocaleString("en")} EGP · min 200`, `المتاح: ${(max / 100).toLocaleString("en")} ج.م · الحد الأدنى 200`)}>
        <Input id="amount" name="amount" inputMode="decimal" required />
      </Field>
      <Field label={tr("Method", "الوسيلة")} htmlFor="method">
        <NativeSelect id="method" name="method">
          <option value="instapay">InstaPay</option>
          <option value="mobile_wallet">{tr("Mobile wallet (Vodafone Cash, etc.)", "محفظة إلكترونية (فودافون كاش وغيرها)")}</option>
          <option value="bank_transfer">{tr("Bank transfer (IBAN)", "تحويل بنكي (IBAN)")}</option>
        </NativeSelect>
      </Field>
      <Field label={tr("InstaPay address / phone / IBAN", "عنوان إنستاباي / رقم الموبايل / IBAN")} htmlFor="destination"><Input id="destination" dir="ltr" name="destination" required /></Field>
      <div className="sm:col-span-3"><SubmitButton>{tr("Request payout", "اطلب السحب")}</SubmitButton></div>
    </ActionForm>
  );
}

export function KycForm({ userId }: { userId: string }) {
  const { tr } = useI18n();
  return (
    <ActionForm action={submitKyc} className="grid gap-4">
      <p className="text-sm text-muted-foreground">{tr("Egyptian regulations and our fraud controls require identity verification before your first payout. Documents are encrypted and only visible to our compliance team.", "القوانين المصرية وإجراءات مكافحة الاحتيال تتطلب توثيق الهوية قبل أول سحب. المستندات مشفّرة ولا يراها إلا فريق الامتثال.")}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5 text-sm"><span className="font-medium">{tr("National ID — front", "البطاقة — الوجه")}</span><FileUploader bucket="kyc" userId={userId} name="front_path" max={1} label={tr("Front", "الوجه")} /></div>
        <div className="grid gap-1.5 text-sm"><span className="font-medium">{tr("National ID — back", "البطاقة — الظهر")}</span><FileUploader bucket="kyc" userId={userId} name="back_path" max={1} label={tr("Back", "الظهر")} /></div>
        <div className="grid gap-1.5 text-sm"><span className="font-medium">{tr("Selfie holding ID", "صورة سيلفي مع البطاقة")}</span><FileUploader bucket="kyc" userId={userId} name="selfie_path" max={1} label={tr("Selfie", "سيلفي")} /></div>
      </div>
      <SubmitButton className="w-fit">{tr("Submit for verification", "أرسل للتوثيق")}</SubmitButton>
    </ActionForm>
  );
}
