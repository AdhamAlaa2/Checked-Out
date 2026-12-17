"use client";
import { Star } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

/**
 * A seller's rating as we earned it: clean sales raise it, fakes and wrong
 * descriptions ("problems") lower it. No score yet → "New seller".
 */
export function SellerRating({ rating, sales, problems, className }: { rating: number | null; sales: number; problems: number; className?: string }) {
  const { tr } = useI18n();
  const parts = [
    `${sales} ${sales === 1 ? tr("sale", "بيعة") : tr("sales", "مبيعات")}`,
    ...(problems > 0 ? [`${problems} ${problems === 1 ? tr("problem", "مشكلة") : tr("problems", "مشاكل")}`] : []),
  ];
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-1.5", className)}>
      {rating == null ? (
        <span className="font-medium text-foreground">{tr("New seller", "بائع جديد")}</span>
      ) : (
        <span className={cn("inline-flex items-center gap-0.5 font-semibold", rating >= 4 ? "text-success" : rating >= 2.5 ? "text-gold" : "text-destructive")}
          aria-label={tr(`Rated ${rating.toFixed(1)} out of 5`, `التقييم ${rating.toFixed(1)} من 5`)}>
          <Star className="size-3.5 fill-current" aria-hidden /> {rating.toFixed(1)}
        </span>
      )}
      <span aria-hidden>·</span> <span>{parts.join(" · ")}</span>
    </span>
  );
}
