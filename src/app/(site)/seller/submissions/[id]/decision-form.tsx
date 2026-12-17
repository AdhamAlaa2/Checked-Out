"use client";
import { useState } from "react";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { decideAssessment } from "@/lib/actions/seller";
import { formatEGP, toPiasters } from "@/lib/money";
import { useI18n } from "@/i18n/client";

export function DecisionForm({ submissionId, recommended, hoped }: { submissionId: string; recommended: number; hoped?: number | null }) {
  const { tr } = useI18n();
  const [type, setType] = useState<"fixed" | "auction">("fixed");
  const [price, setPrice] = useState(String(recommended / 100));
  const chosen = toPiasters(price);

  return (
    <div className="space-y-4">
      <ActionForm action={decideAssessment}>
        <input type="hidden" name="submissionId" value={submissionId} />
        <input type="hidden" name="decision" value="accept" />
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium">{tr("How do you want to sell?", "كيف تريد أن تبيع؟")}</legend>
          <label className="rounded-xl border p-4 text-sm has-[:checked]:border-foreground">
            <input type="radio" name="listing_type" value="fixed" checked={type === "fixed"} onChange={() => setType("fixed")} className="me-2" />
            <span className="font-medium">{tr("Fixed price", "سعر ثابت")}</span>
            <span className="mt-1 block text-muted-foreground">{tr("Sells to the first buyer at the price you set.", "تُباع لأول مشترٍ بالسعر الذي تحدده.")}</span>
          </label>
          <label className="rounded-xl border p-4 text-sm has-[:checked]:border-foreground">
            <input type="radio" name="listing_type" value="auction" checked={type === "auction"} onChange={() => setType("auction")} className="me-2" />
            <span className="font-medium">{tr("Auction", "مزاد")}</span>
            <span className="mt-1 block text-muted-foreground">{tr("1–4 weeks. Highest bidder wins; payment is automatic.", "من أسبوع إلى 4 أسابيع. يفوز صاحب أعلى مزايدة، والدفع تلقائي.")}</span>
          </label>
        </fieldset>

        {type === "fixed" ? (
          <div className="grid gap-2 sm:max-w-sm">
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">{tr("Your price (EGP)", "سعرك (ج.م)")}</span>
              <Input name="price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required />
            </label>
            <div className="flex flex-wrap gap-2 text-xs">
              <button type="button" className="rounded-full border px-3 py-1 hover:border-foreground" onClick={() => setPrice(String(recommended / 100))}>
                {tr("Use our price", "استخدم سعرنا")} {formatEGP(recommended)}
              </button>
              {hoped ? (
                <button type="button" className="rounded-full border px-3 py-1 hover:border-foreground" onClick={() => setPrice(String(hoped / 100))}>
                  {tr("Use your hoped price", "استخدم سعرك المأمول")} {formatEGP(hoped)}
                </button>
              ) : null}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {chosen && chosen < recommended
                ? tr(
                    `Below our valuation of ${formatEGP(recommended)}: buyers will see our valuation next to your price, which usually helps it sell faster.`,
                    `أقل من تقييمنا (${formatEGP(recommended)}): سيرى المشترون تقييمنا بجانب سعرك، وهذا يساعد عادةً على البيع أسرع.`,
                  )
                : chosen && chosen > recommended
                  ? tr(
                      `Above our valuation of ${formatEGP(recommended)}. Buyers won't see our valuation; it may take longer to sell.`,
                      `أعلى من تقييمنا (${formatEGP(recommended)}). لن يرى المشترون تقييمنا، وقد يستغرق البيع وقتاً أطول.`,
                    )
                  : tr("This is our recommended price.", "هذا هو السعر الذي نقترحه.")}
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1.5 text-sm">{tr("Duration", "المدة")}
              <NativeSelect name="duration" defaultValue="14">
                <option value="7">{tr("1 week", "أسبوع")}</option><option value="14">{tr("2 weeks", "أسبوعان")}</option><option value="21">{tr("3 weeks", "3 أسابيع")}</option><option value="28">{tr("4 weeks", "4 أسابيع")}</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 text-sm">{tr("Starting bid (EGP)", "سعر البداية (ج.م)")}
              <Input name="start_price" inputMode="decimal" defaultValue={Math.max(100, Math.round(recommended / 200))} />
            </label>
            <label className="grid gap-1.5 text-sm">{tr("Reserve (optional)", "الحد الأدنى (اختياري)")}
              <Input name="reserve_price" inputMode="decimal" placeholder={tr("Hidden minimum", "حد أدنى مخفي")} />
            </label>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {tr("Next we photograph your item in the studio; it goes on sale automatically when the photos are done.", "بعدها نصوّر قطعتك في الاستوديو، وتُعرض للبيع تلقائياً فور انتهاء التصوير.")}
        </p>
        <SubmitButton size="lg" className="h-11 px-8">{tr("Accept & send to photography", "موافقة وأرسلها للتصوير")}</SubmitButton>
      </ActionForm>
      <ActionForm action={decideAssessment}>
        <input type="hidden" name="submissionId" value={submissionId} />
        <input type="hidden" name="decision" value="reject" />
        <SubmitButton variant="ghost" className="text-destructive">{tr("Reject assessment & return my item", "ارفض التقييم وأعد قطعتي")}</SubmitButton>
      </ActionForm>
    </div>
  );
}
