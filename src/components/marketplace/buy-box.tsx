"use client";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { addToCart } from "@/lib/actions/shop";
import { useI18n } from "@/i18n/client";

export function BuyBox({ productId, returnTo, disabled }: { productId: string; returnTo: string; disabled?: boolean }) {
  const { tr } = useI18n();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <ActionForm action={addToCart}>
        <input type="hidden" name="productId" value={productId} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <input type="hidden" name="buyNow" value="1" />
        <SubmitButton size="lg" className="h-12 w-full" disabled={disabled}>{tr("Buy now", "اشترِ الآن")}</SubmitButton>
      </ActionForm>
      <ActionForm action={addToCart}>
        <input type="hidden" name="productId" value={productId} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <SubmitButton size="lg" variant="outline" className="h-12 w-full" disabled={disabled}>{tr("Add to bag", "أضف للسلة")}</SubmitButton>
      </ActionForm>
    </div>
  );
}
