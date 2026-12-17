"use client";
import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";

export function ProductGallery({ images, title }: { images: { id: string; url: string; alt_text: string | null }[]; title: string }) {
  const { tr } = useI18n();
  const [active, setActive] = useState(0);
  if (!images.length) return <div className="aspect-[4/5] rounded-2xl bg-muted" />;
  const current = images[Math.min(active, images.length - 1)];
  return (
    <div className="flex flex-col-reverse gap-3 lg:flex-row">
      <div className="flex gap-2 overflow-x-auto lg:flex-col" role="tablist" aria-label={tr("Product photos", "صور القطعة")}>
        {images.map((img, i) => (
          <button
            key={img.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            onClick={() => setActive(i)}
            className={cn("relative size-16 shrink-0 overflow-hidden rounded-lg border-2 bg-muted", i === active ? "border-foreground" : "border-transparent")}
          >
            <Image src={img.url} alt="" fill sizes="64px" className="object-cover" />
          </button>
        ))}
      </div>
      <div className="relative aspect-[4/5] flex-1 overflow-hidden rounded-2xl bg-muted">
        <Image src={current.url} alt={current.alt_text ?? title} fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
      </div>
    </div>
  );
}
