"use client";
import { useActionState, useState } from "react";
import { Field } from "@/components/forms/field";
import { FileUploader } from "@/components/forms/file-uploader";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { submitItem } from "@/lib/actions/seller";
import type { Brand, Category } from "@/lib/types";
import { usePreserveFormOnError } from "@/hooks/use-preserve-form";
import { useI18n } from "@/i18n/client";

export function SubmitForm({
  userId, brands, categories, addresses,
}: { userId: string; brands: Brand[]; categories: Category[]; addresses: { id: string; street: string; district: string }[] }) {
  const { tr, m, locale } = useI18n();
  const cn = (c: Category) => (locale === "ar" && c.name_ar ? c.name_ar : c.name);
  const [state, action] = useActionState(submitItem, null);
  const { formRef, capture } = usePreserveFormOnError(state);
  const [handover, setHandover] = useState("dropoff");
  const [proof, setProof] = useState("none");
  const err = (k: string) => (state?.fieldErrors?.[k]?.[0] ? m(state.fieldErrors[k]![0]) : undefined);
  const parents = categories.filter((c) => !c.parent_id);

  return (
    <form ref={formRef} onSubmit={capture} action={action} className="grid max-w-2xl gap-5">
      <Field label={tr("Item title", "اسم القطعة")} htmlFor="title" hint={tr("e.g. Nike oversized logo tee, black", "مثلاً: تيشيرت Nike أوفرسايز بلوجو، أسود")}>
        <Input id="title" name="title" required maxLength={140} />
        {err("title") && <p className="text-xs text-destructive">{err("title")}</p>}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={tr("Category", "الفئة")} htmlFor="category_id">
          <NativeSelect id="category_id" name="category_id" required defaultValue="">
            <option value="" disabled>{tr("Choose", "اختر")}</option>
            {parents.map((p) => (
              <optgroup key={p.id} label={cn(p)}>
                {categories.filter((c) => c.parent_id === p.id).map((c) => <option key={c.id} value={c.id}>{cn(c)}</option>)}
              </optgroup>
            ))}
          </NativeSelect>
        </Field>
        <Field label={tr("Brand", "الماركة")} htmlFor="brand_id">
          <NativeSelect id="brand_id" name="brand_id" defaultValue="">
            <option value="">{tr("Other (type below)", "أخرى (اكتبها بالأسفل)")}</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </NativeSelect>
        </Field>
        <Field label={tr("Brand (if not listed)", "الماركة (إن لم تكن في القائمة)")} htmlFor="claimed_brand"><Input id="claimed_brand" name="claimed_brand" /></Field>
        <Field label={tr("Size on label", "المقاس المكتوب")} htmlFor="size_label"><Input id="size_label" name="size_label" placeholder="M / 32 / 43 / OS" /></Field>
      </div>
      <Field label={tr("Tell us about it", "احكِ لنا عنها")} htmlFor="seller_description" hint={tr("Where you bought it, how often it was worn, any flaws you know of.", "من أين اشتريتها، كم مرة لُبست، وأي عيوب تعرفها.")}>
        <Textarea id="seller_description" name="seller_description" rows={4} maxLength={4000} />
      </Field>
      <Field label={tr("Price you hope for (EGP, optional)", "السعر الذي تتمناه (ج.م، اختياري)")} htmlFor="expected_price" hint={tr("Our specialists will recommend a price based on condition and market data.", "سيقترح خبراؤنا سعراً حسب الحالة وأسعار السوق.")}>
        <Input id="expected_price" name="expected_price" inputMode="decimal" />
      </Field>
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">{tr("Photos (optional, helps us prepare)", "صور (اختياري، تساعدنا في التحضير)")}</span>
        <FileUploader bucket="submissions" userId={userId} folder="items" name="photo_paths" max={8} label={tr("Add photos", "أضف صوراً")} />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{tr("What proof do you have?", "ما الإثبات الذي معك؟")}</legend>
        <p className="text-xs text-muted-foreground">{tr("Proof helps it sell faster and for more. Only our team sees your papers; buyers see a label.", "الإثبات يساعد على البيع أسرع وبسعر أعلى. فريقنا فقط يرى أوراقك، والمشتري يرى توضيحاً فقط.")}</p>
        {[
          ["receipt_tags", tr("Receipt and original tags", "فاتورة وتيكت أصلي")],
          ["bought_abroad", tr("Bought abroad: receipt and flight ticket", "مشتراة من الخارج: فاتورة وتذكرة طيران")],
          ["tags_box", tr("Original tags or box only", "تيكت أو علبة أصلية فقط")],
          ["none", tr("No proof", "لا يوجد إثبات")],
        ].map(([v, l]) => (
          <label key={v} className="flex items-center gap-2 rounded-xl border p-3 text-sm has-[:checked]:border-foreground">
            <input type="radio" name="proof_kind" value={v} checked={proof === v} onChange={() => setProof(v)} /> {l}
          </label>
        ))}
      </fieldset>
      {(proof === "receipt_tags" || proof === "bought_abroad") && (
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">{tr("Receipt or order email", "الفاتورة أو إيميل الطلب")}</span>
          <FileUploader bucket="submissions" userId={userId} folder="receipts" name="purchase_proof_path" max={1} accept="image/*,application/pdf" label={tr("Receipt", "الفاتورة")} />
        </div>
      )}
      {proof === "bought_abroad" && (
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">{tr("Flight ticket or boarding pass", "تذكرة الطيران أو بطاقة الصعود")}</span>
            <FileUploader bucket="submissions" userId={userId} folder="travel" name="travel_proof_path" max={1} accept="image/*,application/pdf" label={tr("Ticket", "التذكرة")} />
          </div>
          <Field label={tr("Country you bought it in", "البلد الذي اشتريتها منه")} htmlFor="purchase_country">
            <Input id="purchase_country" name="purchase_country" maxLength={60} placeholder={tr("e.g. Italy", "مثلاً: إيطاليا")} />
          </Field>
        </div>
      )}
      <Field label={tr("Original price you paid (EGP, optional)", "السعر الأصلي الذي دفعته (ج.م، اختياري)")} htmlFor="original_price" hint={tr("We show it crossed out next to your price, so buyers see the value.", "نعرضه مشطوباً بجانب سعرك، ليرى المشتري القيمة.")}>
        <Input id="original_price" name="original_price" inputMode="decimal" />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{tr("How will you hand it over?", "كيف ستسلّمها؟")}</legend>
        {[
          ["dropoff", tr("Drop off at our studio (free)", "تسليم في الاستوديو (مجاناً)")],
          ["pickup", tr("Book a pickup (Cairo, Zayed, October)", "احجز استلاماً (القاهرة، زايد، أكتوبر)")],
        ].map(([v, l]) => (
          <label key={v} className="flex items-center gap-2 rounded-xl border p-3 text-sm has-[:checked]:border-foreground">
            <input type="radio" name="handover_method" value={v} checked={handover === v} onChange={() => setHandover(v)} /> {l}
          </label>
        ))}
      </fieldset>
      {handover === "pickup" && (
        <Field label={tr("Pickup address", "عنوان الاستلام")} htmlFor="pickup_address_id" hint={addresses.length ? undefined : tr("Add an address in your account first.", "أضف عنواناً في حسابك أولاً.")}>
          <NativeSelect id="pickup_address_id" name="pickup_address_id" required>
            {addresses.map((a) => <option key={a.id} value={a.id}>{a.street}, {a.district}</option>)}
          </NativeSelect>
        </Field>
      )}
      {state && !state.ok && <p role="alert" className="text-sm text-destructive">{m(state.message)}</p>}
      <SubmitButton size="lg" className="h-11 w-fit px-8" pendingText={tr("Submitting…", "جارٍ الإرسال…")}>{tr("Submit for verification", "أرسل للفحص")}</SubmitButton>
    </form>
  );
}
