"use client";
import { useNow } from "@/hooks/use-now";
import { useI18n } from "@/i18n/client";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function Countdown({ endsAt, className }: { endsAt: string; className?: string }) {
  const { t } = useI18n();
  const now = useNow();
  if (now === null) return <span className={className}>&nbsp;</span>;
  const left = new Date(endsAt).getTime() - now;
  if (left <= 0) return <span className={className}>{t.common.ended}</span>;
  const { d, h, m, s } = parts(left);
  const urgent = left < 5 * 60 * 1000;
  return (
    <span className={className} data-urgent={urgent || undefined} dir="ltr">
      <span className={urgent ? "text-destructive" : undefined}>
        {d > 0 && `${d}d `}
        {String(h).padStart(2, "0")}:{String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
      </span>
    </span>
  );
}
