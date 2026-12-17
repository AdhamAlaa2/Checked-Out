"use client";
import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { createTicket } from "@/lib/actions/account";
import { useI18n } from "@/i18n/client";

export function NewTicketForm({ orders, defaultOrder }: { orders: { id: string; code: string }[]; defaultOrder?: string }) {
  const { tr } = useI18n();
  const topics: Record<string, string> = {
    order: tr("Order", "طلب"), delivery: tr("Delivery", "التوصيل"), payment: tr("Payment", "الدفع"), refund: tr("Refund", "استرداد"),
    authentication: tr("Authentication", "الأصالة"), auction: tr("Auction", "مزاد"), account: tr("Account", "الحساب"),
    seller: tr("Selling", "البيع"), other: tr("Other", "أخرى"),
  };
  return (
    <ActionForm action={createTicket} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tr("Topic", "الموضوع")} htmlFor="category">
          <NativeSelect id="category" name="category" defaultValue={defaultOrder ? "order" : "other"}>
            {Object.entries(topics).map(([c, name]) => (
              <option key={c} value={c}>{name}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={tr("Related order (optional)", "الطلب المرتبط (اختياري)")} htmlFor="order_id">
          <NativeSelect id="order_id" name="order_id" defaultValue={defaultOrder ?? ""}>
            <option value="">{tr("None", "لا يوجد")}</option>
            {orders.map((o) => <option key={o.id} value={o.id}>{o.code}</option>)}
          </NativeSelect>
        </Field>
      </div>
      <Field label={tr("Subject", "العنوان")} htmlFor="subject"><Input id="subject" name="subject" required /></Field>
      <Field label={tr("How can we help?", "كيف نساعدك؟")} htmlFor="body"><Textarea id="body" name="body" rows={5} required /></Field>
      <SubmitButton className="w-fit">{tr("Open ticket", "إرسال الطلب")}</SubmitButton>
    </ActionForm>
  );
}
