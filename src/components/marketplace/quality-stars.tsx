"use client";
import { Star, StarHalf } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/config";

export function QualityStars({ score, size = "sm", className }: { score: number | null; size?: "sm" | "lg"; className?: string }) {
  const { t } = useI18n();
  if (score == null) return null;
  const full = Math.floor(score);
  const half = score - full >= 0.5;
  const cls = size === "lg" ? "size-5" : "size-3.5";
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={fmt(t.common.qualityAria, { score })}>
      {Array.from({ length: 5 }, (_, i) =>
        i < full ? (
          <Star key={i} className={cn(cls, "fill-foreground text-foreground")} aria-hidden />
        ) : i === full && half ? (
          <StarHalf key={i} className={cn(cls, "fill-foreground text-foreground")} aria-hidden />
        ) : (
          <Star key={i} className={cn(cls, "text-muted-foreground/40")} aria-hidden />
        ),
      )}
      <span className={cn("ms-1 font-medium tabular-nums", size === "lg" ? "text-base" : "text-xs")}>{Number(score).toFixed(1)}</span>
    </span>
  );
}
