"use client";
import Link from "next/link";
import { ShoppingBag, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";

/** Buying ⇄ Selling toggle at the top of the buyer and seller dashboards. */
export function ModeSwitch({ mode, isSeller }: { mode: "buy" | "sell"; isSeller: boolean }) {
  const { t } = useI18n();
  const tab = (active: boolean) =>
    cn(
      "flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
      active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
    );
  return (
    <div className="mb-4 flex rounded-lg bg-muted p-1" role="tablist" aria-label={t.nav.switchAria}>
      <Link href="/account" role="tab" aria-selected={mode === "buy"} className={tab(mode === "buy")}>
        <ShoppingBag className="size-4" aria-hidden /> {t.nav.buying}
      </Link>
      <Link href={isSeller ? "/seller" : "/seller/subscription"} role="tab" aria-selected={mode === "sell"} className={tab(mode === "sell")}>
        <Store className="size-4" aria-hidden /> {t.nav.selling}
      </Link>
    </div>
  );
}
