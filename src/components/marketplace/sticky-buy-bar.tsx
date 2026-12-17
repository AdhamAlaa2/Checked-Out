"use client";
import { useEffect, useState } from "react";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { addToCart } from "@/lib/actions/shop";
import { formatEGP } from "@/lib/money";
import { useI18n } from "@/i18n/client";

/**
 * Phones: once the main Buy box scrolls out of view, keep the price and
 * "Buy now" pinned just above the tab bar.
 */
export function StickyBuyBar({ productId, price, returnTo, targetId }: { productId: string; price: number; returnTo: string; targetId: string }) {
  const { tr } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [targetId]);
  return (
    <div
      className={`fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/95 px-4 py-2.5 backdrop-blur transition-transform duration-200 md:hidden ${show ? "translate-y-0" : "pointer-events-none translate-y-[200%]"}`}
      aria-hidden={!show}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-lg font-semibold tabular-nums">{formatEGP(price)}</p>
        <ActionForm action={addToCart} className="space-y-0">
          <input type="hidden" name="productId" value={productId} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <input type="hidden" name="buyNow" value="1" />
          <SubmitButton size="lg" className="h-11 px-8" tabIndex={show ? 0 : -1}>{tr("Buy now", "اشترِ الآن")}</SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}
