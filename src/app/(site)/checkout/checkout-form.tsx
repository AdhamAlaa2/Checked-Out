"use client";
import { useActionState, useEffect, useState } from "react";
import { Banknote, CreditCard, Gift, Wallet } from "lucide-react";
import { SubmitButton } from "@/components/forms/submit-button";
import { formatEGP } from "@/lib/money";
import { placeOrder } from "@/lib/actions/checkout";
import { cn } from "@/lib/utils";
import { usePreserveFormOnError } from "@/hooks/use-preserve-form";
import { useI18n } from "@/i18n/client";

interface Address { id: string; recipient_name: string; district: string; street: string; is_default: boolean; zone: { id: string; name: string; name_ar?: string | null; fee: number } | null }

export function CheckoutForm({
  addresses, subtotal, fee, walletBalance, deliveryDiscountBps, codMaxTotal, codBlocked,
}: {
  addresses: Address[]; subtotal: number; fee: number; walletBalance: number;
  deliveryDiscountBps: number; codMaxTotal: number; codBlocked: boolean;
}) {
  const { tr, locale, m } = useI18n();
  const [state, action] = useActionState(placeOrder, null);
  const [giftWrap, setGiftWrap] = useState(false);
  const [giftReceipt, setGiftReceipt] = useState(false);
  const { formRef, capture } = usePreserveFormOnError(state);
  // Sync the gift state from the boxes themselves: on load (a box ticked before the page
  // finished loading fires no change event) and after a failed submit restores the form.
  useEffect(() => {
    if (state?.ok) return;
    const id = requestAnimationFrame(() => {
      const f = formRef.current;
      if (!f) return;
      setGiftWrap(!!f.querySelector<HTMLInputElement>('input[name="gift_wrap"]')?.checked);
      setGiftReceipt(!!f.querySelector<HTMLInputElement>('input[name="gift_receipt"]')?.checked);
    });
    return () => cancelAnimationFrame(id);
  }, [state, formRef]);
  const defaultAddr = addresses.find((a) => a.is_default) ?? addresses[0];
  const [addressId, setAddressId] = useState(defaultAddr?.id);
  const [method, setMethod] = useState("card");

  // Mirrors SQL delivery_fee_for(): Premium sellers' items ship at a discount.
  const deliveryFor = (zoneFee = 0) => Math.round((zoneFee * (10000 - deliveryDiscountBps)) / 10000);
  const selected = addresses.find((a) => a.id === addressId) ?? defaultAddr;
  const delivery = deliveryFor(selected?.zone?.fee);
  const total = subtotal + fee + delivery;
  const codAllowed = !codBlocked && total < codMaxTotal;
  const effectiveMethod = method === "cod" && !codAllowed ? "card" : method;

  const methods = [
    { v: "card", t: tr("Card or mobile wallet", "كارت أو محفظة إلكترونية"), d: "Visa, Mastercard, Meeza, Vodafone Cash", I: CreditCard, disabled: false },
    { v: "wallet", t: tr("Checked Out wallet", "محفظة Checked Out"), d: `${tr("Balance", "الرصيد")} ${formatEGP(walletBalance)}`, I: Wallet, disabled: walletBalance < total },
    {
      v: "cod",
      t: tr("Cash on delivery", "الدفع عند الاستلام"),
      d: codBlocked
        ? tr("Not available on your account after refused deliveries", "غير متاح لحسابك بسبب رفض استلام سابق")
        : codAllowed
          ? tr("Pay the courier in cash when it arrives", "ادفع للمندوب نقداً عند الاستلام")
          : tr(`Only for orders under ${formatEGP(codMaxTotal)}`, `متاح فقط للطلبات الأقل من ${formatEGP(codMaxTotal)}`),
      I: Banknote,
      disabled: !codAllowed,
    },
  ];

  return (
    <form ref={formRef} onSubmit={capture} action={action} className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold">{tr("Delivery address", "عنوان التوصيل")}</h2>
        <div className="mt-3 grid gap-2">
          {addresses.map((a) => (
            <label key={a.id} className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 has-[:checked]:border-foreground">
              <input type="radio" name="addressId" value={a.id} checked={a.id === selected?.id} onChange={() => setAddressId(a.id)} className="mt-1" />
              <span className="text-sm">
                <span className="font-medium">{a.recipient_name}</span> — {a.street}, {a.district}
                <span className="block text-muted-foreground">
                  {locale === "ar" && a.zone?.name_ar ? a.zone.name_ar : a.zone?.name} · {tr("delivery", "التوصيل")} {formatEGP(deliveryFor(a.zone?.fee))}
                </span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold">{tr("Payment", "الدفع")}</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {methods.map(({ v, t, d, I, disabled }) => (
            <label
              key={v}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-4 has-[:checked]:border-foreground",
                disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
              )}
            >
              <input type="radio" name="method" value={v} checked={effectiveMethod === v} disabled={disabled} onChange={() => setMethod(v)} className="mt-1" />
              <span className="text-sm">
                <span className="flex items-center gap-1.5 font-medium"><I className="size-4" /> {t}</span>
                <span className="block text-muted-foreground">{d}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="group/gift space-y-3">
        <h2 className="flex items-center gap-2 font-semibold"><Gift className="size-4" aria-hidden /> {tr("Is it a gift?", "هل هي هدية؟")}</h2>
        <label className="flex items-start gap-3 rounded-xl border p-3 text-sm has-[:checked]:border-foreground">
          <input type="checkbox" name="gift_wrap" defaultChecked={giftWrap} onChange={(e) => setGiftWrap(e.target.checked)} className="mt-1" />
          <span><span className="font-medium">{tr("Gift wrap", "تغليف هدية")}</span><span className="block text-muted-foreground">{tr("Free. We wrap it in our studio.", "مجاناً. نغلّفها في الاستوديو.")}</span></span>
        </label>
        <label className="flex items-start gap-3 rounded-xl border p-3 text-sm has-[:checked]:border-foreground">
          <input type="checkbox" name="gift_receipt" defaultChecked={giftReceipt} onChange={(e) => setGiftReceipt(e.target.checked)} className="mt-1" />
          <span><span className="font-medium">{tr("Gift receipt", "إيصال هدية")}</span><span className="block text-muted-foreground">{tr("No price inside the parcel.", "بدون سعر داخل الشحنة.")}</span></span>
        </label>
        {/* Always rendered so a typed note survives a failed submit. Shown by CSS, not state, so a
            box ticked before the page's scripts load still opens it. */}
        {(
          <label className="hidden gap-1.5 text-sm group-has-[input[type=checkbox]:checked]/gift:grid">
            <span className="font-medium">{tr("Gift note (optional)", "كارت الهدية (اختياري)")}</span>
            <textarea name="gift_note" maxLength={300} rows={2} placeholder={tr("Happy birthday! — Sara", "عيد ميلاد سعيد! — سارة")} className="rounded-lg border bg-background p-2.5 outline-none focus:border-ring" />
            <span className="text-xs text-muted-foreground">{tr("Sending it to someone else? Choose or add their address above.", "ترسلها لشخص آخر؟ اختر عنوانه أو أضفه بالأعلى.")}</span>
          </label>
        )}
        {(giftWrap || giftReceipt) && effectiveMethod === "cod" && (
          <p className="rounded-lg bg-gold/10 px-3 py-2 text-xs text-gold">{tr("With cash on delivery, whoever receives the parcel pays at the door. If it's a surprise, pay by card or wallet.", "مع الدفع عند الاستلام، من يستلم الشحنة يدفع عند الباب. لو كانت مفاجأة، ادفع بالكارت أو المحفظة.")}</p>
        )}
      </section>

      <section>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">{tr("Note for the courier (optional)", "ملاحظة للمندوب (اختياري)")}</span>
          <textarea name="note" maxLength={500} rows={2} className="rounded-lg border bg-background p-2.5 outline-none focus:border-ring" />
        </label>
      </section>

      {state && !state.ok && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{m(state.message)}</p>}
      <div className="rounded-2xl border p-5 text-sm">
        <div className="flex justify-between"><span>{tr("Subtotal", "المجموع")}</span><span className="tabular-nums">{formatEGP(subtotal)}</span></div>
        <div className="mt-1 flex justify-between text-muted-foreground"><span>{tr("Buyer protection (5%)", "حماية المشتري (5%)")}</span><span className="tabular-nums">{formatEGP(fee)}</span></div>
        <div className="mt-1 flex justify-between text-muted-foreground">
          <span>
            {tr("Delivery", "التوصيل")}
            {deliveryDiscountBps > 0 && <span className="ms-1 text-success">· {tr(`${deliveryDiscountBps / 100}% off from Premium sellers`, `خصم ${deliveryDiscountBps / 100}% من بائع مميز`)}</span>}
          </span>
          <span className="tabular-nums">{formatEGP(delivery)}</span>
        </div>
        <div className="mt-3 flex justify-between border-t pt-3 text-base font-semibold"><span>{tr("Total", "الإجمالي")}</span><span className="tabular-nums">{formatEGP(total)}</span></div>
        {effectiveMethod === "cod" && (
          <p className="mt-2 text-xs text-muted-foreground">
            {tr("Have the exact amount ready. Refusing to pay at the door cancels the order, and repeated refusals switch off cash on delivery for your account.",
                "جهّز المبلغ بالضبط. رفض الدفع عند الباب يلغي الطلب، وتكرار الرفض يوقف الدفع عند الاستلام لحسابك.")}
          </p>
        )}
      </div>
      <SubmitButton size="lg" className="h-12 w-full" pendingText={tr("Reserving your items…", "جارٍ حجز القطع…")}>
        {effectiveMethod === "cod" ? tr("Place order — pay on delivery", "تأكيد الطلب — الدفع عند الاستلام") : tr("Place order", "تأكيد الطلب")}
      </SubmitButton>
    </form>
  );
}
