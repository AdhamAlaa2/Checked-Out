"use client";
import { ActionForm } from "./action-form";
import { SubmitButton } from "./submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { addAddress } from "@/lib/actions/account";
import { formatEGP } from "@/lib/money";
import { useI18n } from "@/i18n/client";

export function AddressForm({ zones }: { zones: { id: string; name: string; name_ar?: string | null; fee: number }[] }) {
  const { tr, locale } = useI18n();
  return (
    <ActionForm action={addAddress} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="zone_id">{tr("Delivery area", "منطقة التوصيل")}</Label>
        <NativeSelect id="zone_id" name="zone_id" required defaultValue="">
          <option value="" disabled>{tr("Choose area", "اختر المنطقة")}</option>
          {zones.map((z) => <option key={z.id} value={z.id}>{locale === "ar" && z.name_ar ? z.name_ar : z.name} — {tr("delivery", "التوصيل")} {formatEGP(z.fee)}</option>)}
        </NativeSelect>
      </div>
      {(
        [
          ["recipient_name", tr("Recipient name", "اسم المستلم"), true],
          ["phone", tr("Mobile", "الموبايل"), true],
          ["district", tr("District / compound", "الحي / الكمبوند"), true],
          ["street", tr("Street", "الشارع"), true],
          ["building", tr("Building", "العمارة"), false],
          ["floor", tr("Floor", "الدور"), false],
          ["apartment", tr("Apartment", "الشقة"), false],
          ["landmark", tr("Landmark", "علامة مميزة"), false],
        ] as const
      ).map(([name, label, required]) => (
        <div key={name} className="grid gap-1.5">
          <Label htmlFor={name}>{label}</Label>
          <Input id={name} name={name} required={required} />
        </div>
      ))}
      <input type="hidden" name="label" value="Home" />
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="is_default" value="true" /> {tr("Make this my default address (used for auctions)", "اجعله عنواني الافتراضي (يُستخدم في المزادات)")}
      </label>
      <div className="sm:col-span-2">
        <SubmitButton variant="outline">{tr("Save address", "حفظ العنوان")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
