"use client";
import Image from "next/image";
import Link from "next/link";
import { Gavel } from "lucide-react";
import type { LiveAuction } from "@/lib/queries";
import { formatEGP } from "@/lib/money";
import { useI18n } from "@/i18n/client";
import { Countdown } from "./countdown";

/** Tall, story-style auction card: photo fills the card, live badge on top, bid panel at the bottom. */
export function LiveAuctionCard({ auction, priority = false }: { auction: LiveAuction; priority?: boolean }) {
  const { tr } = useI18n();
  const p = auction.product;
  if (!p) return null;
  return (
    <Link
      href={`/products/${p.slug}`}
      className="group relative block aspect-[9/14] overflow-hidden rounded-[1.4rem] bg-foreground text-background focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {p.primary_image_url ? (
        <Image
          src={p.primary_image_url}
          alt={p.title}
          fill
          sizes="(min-width: 1024px) 22vw, (min-width: 640px) 33vw, 60vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          priority={priority}
        />
      ) : (
        <div className="flex h-full items-center justify-center text-background/40">
          <Gavel className="size-10" aria-hidden />
        </div>
      )}
      {/* soft shade so the white text stays readable on any photo */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/70" aria-hidden />

      <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-live px-2 py-1 text-xs font-extrabold text-live-foreground">
          <span className="live-dot size-1.5 rounded-full bg-live-foreground" aria-hidden />
          {tr("LIVE", "مباشر")}
        </span>
        <span className="rounded-lg bg-black/45 px-2 py-1 text-xs font-bold tabular-nums text-white backdrop-blur">
          <Countdown endsAt={auction.ends_at} />
        </span>
      </div>

      <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-card/95 p-3 text-card-foreground backdrop-blur">
        <p className="line-clamp-1 text-xs text-muted-foreground">
          {[p.brand?.name, p.size_label].filter(Boolean).join(" · ")}
        </p>
        <p className="line-clamp-1 text-sm font-bold">{p.title}</p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-base font-extrabold tabular-nums leading-tight">{formatEGP(auction.current_price)}</p>
            <p className="text-[11px] text-muted-foreground">
              {auction.bid_count} {tr("bids", "مزايدة")}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-primary px-3.5 py-2 text-xs font-extrabold text-primary-foreground transition-transform group-hover:scale-105">
            {tr("Bid", "زايد")}
          </span>
        </div>
      </div>
    </Link>
  );
}
