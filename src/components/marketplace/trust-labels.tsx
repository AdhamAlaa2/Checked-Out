"use client";
import { Gift, Plane, Receipt, ShieldCheck, Tag } from "lucide-react";
import type { ProofLevel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatEGP } from "@/lib/money";
import { useI18n } from "@/i18n/client";

const PROOF = {
  receipt_tags: { icon: Receipt, en: "Receipt + tags", ar: "فاتورة + تيكت" },
  bought_abroad: { icon: Plane, en: "Bought abroad", ar: "مشتراة من الخارج" },
  tags_box: { icon: Tag, en: "Original tags", ar: "تيكت أصلي" },
} as const;

const pill = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold";

/** Proof label: what papers our team saw for this item. Nothing for "none". */
export function ProofBadge({ level, className }: { level: ProofLevel | null | undefined; className?: string }) {
  const { tr } = useI18n();
  if (!level || level === "none") return null;
  const p = PROOF[level];
  return (
    <span className={cn(pill, "bg-primary/10 text-primary", className)}>
      <p.icon className="size-3.5" aria-hidden />
      {tr(p.en, p.ar)}
    </span>
  );
}

/** Shown on every item: we graded it ourselves. */
export function CheckedBadge({ className }: { className?: string }) {
  const { tr } = useI18n();
  return (
    <span className={cn(pill, "bg-success/10 text-success", className)}>
      <ShieldCheck className="size-3.5" aria-hidden />
      {tr("Condition checked", "الحالة مفحوصة")}
    </span>
  );
}

export function GiftReadyBadge({ className }: { className?: string }) {
  const { tr } = useI18n();
  return (
    <span className={cn(pill, "bg-live/10 text-live", className)}>
      <Gift className="size-3.5" aria-hidden />
      {tr("Gift-ready", "جاهزة كهدية")}
    </span>
  );
}

/** Original retail price, struck through. Only when it is above our price. */
export function OriginalPrice({ original, price, className }: { original: number | null | undefined; price: number | null | undefined; className?: string }) {
  const { tr } = useI18n();
  if (!original || !price || original <= price) return null;
  return (
    <span className={cn("text-muted-foreground", className)}>
      <span className="sr-only">{tr("Originally", "السعر الأصلي")} </span>
      <s>{formatEGP(original)}</s>
    </span>
  );
}
