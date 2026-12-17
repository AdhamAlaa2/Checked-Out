"use client";
import Image from "next/image";
import Link from "next/link";
import { Gavel } from "lucide-react";
import type { ProductCardData } from "@/lib/types";
import { formatEGP } from "@/lib/money";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/config";
import { label } from "@/i18n/label";
import { CheckedBadge, GiftReadyBadge, OriginalPrice, ProofBadge } from "./trust-labels";
import { isGiftReady } from "@/lib/trust";
import { QualityStars } from "./quality-stars";

export function ProductCard({ product, priority = false }: { product: ProductCardData; priority?: boolean }) {
  const { t } = useI18n();
  const isAuction = product.listing_type === "auction";
  const sold = product.status === "sold" || product.status === "delivered" || product.status === "reserved";
  return (
    <Link href={`/products/${product.slug}`} className="group block focus-visible:outline-none">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[1.4rem] bg-muted">
        {product.primary_image_url ? (
          <Image
            src={product.primary_image_url}
            alt={product.title}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            priority={priority}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1 bg-card text-center">
            <span className="keep-tracking text-sm font-extrabold tracking-[-0.04em]" dir="ltr" lang="en">checked<span className="text-primary">out</span></span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{t.common.photoComingSoon}</span>
          </div>
        )}
        <div className="absolute start-2.5 top-2.5 flex flex-col items-start gap-1">
          {product.proof_level && product.proof_level !== "none" ? (
            <ProofBadge level={product.proof_level} className="bg-card/95 shadow-sm backdrop-blur" />
          ) : (
            <CheckedBadge className="bg-card/95 shadow-sm backdrop-blur" />
          )}
          {!isAuction && isGiftReady(product) && <GiftReadyBadge className="bg-card/95 shadow-sm backdrop-blur" />}
          {isAuction && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-live px-2.5 py-1 text-xs font-bold text-live-foreground">
              <span className="live-dot size-1.5 rounded-full bg-live-foreground" aria-hidden />
              <Gavel className="size-3" aria-hidden /> {t.common.auction}
            </span>
          )}
        </div>
        {sold && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60 text-sm font-semibold uppercase tracking-widest">
            {t.common.sold}
          </div>
        )}
      </div>
      <div className="mt-3 space-y-1 px-0.5">
        <p className="text-xs font-semibold text-muted-foreground">{product.brand?.name ?? "—"}</p>
        <p className="line-clamp-1 text-[15px] font-bold group-hover:text-primary">{product.title}</p>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {product.size_label ? fmt(t.common.sizeX, { size: product.size_label }) : ""}
            {product.condition_grade ? ` · ${label(t, "condition", product.condition_grade)}` : ""}
          </span>
          <QualityStars score={product.quality_score} />
        </div>
        <p className="text-base font-extrabold tabular-nums">
          {isAuction && <span className="me-1 text-xs font-normal text-muted-foreground">{t.common.currentBid}</span>}
          {formatEGP(product.price)}
          {!isAuction && <OriginalPrice original={product.original_price} price={product.price} className="ms-2 text-xs font-medium" />}
        </p>
      </div>
    </Link>
  );
}

export function ProductGrid({ products }: { products: ProductCardData[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < 4} />
      ))}
    </div>
  );
}
