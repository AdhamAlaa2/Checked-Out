"use client";
import { useEffect, useState } from "react";
import { Gavel, Info } from "lucide-react";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { formatEGP } from "@/lib/money";
import { placeBid } from "@/lib/actions/shop";
import { Countdown } from "./countdown";
import { useNow } from "@/hooks/use-now";
import { useI18n } from "@/i18n/client";

interface LiveAuction {
  id: string;
  status: string;
  current_price: number;
  bid_count: number;
  bidder_count: number;
  ends_at: string;
  extension_count: number;
  reserve_price: number | null;
  leading_bidder_id: string | null;
}

/** Mirrors SQL public.auction_increment (piasters). */
function increment(p: number) {
  if (p < 50000) return 2500;
  if (p < 100000) return 5000;
  if (p < 500000) return 10000;
  if (p < 1000000) return 25000;
  if (p < 5000000) return 50000;
  return 100000;
}

export function BidPanel({
  initial,
  userId,
  isSeller,
  feeBps,
  returnTo,
}: {
  initial: LiveAuction;
  userId: string | null;
  isSeller: boolean;
  feeBps: number;
  returnTo: string;
}) {
  // Realtime payloads and refreshed server props can arrive in either order: show whichever is newer.
  const { tr } = useI18n();
  const [rt, setLive] = useState<Partial<LiveAuction> | null>(null);
  const a: LiveAuction =
    rt && (rt.bid_count ?? 0) >= initial.bid_count ? { ...initial, ...rt } : initial;

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`auction:${initial.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "auctions", filter: `id=eq.${initial.id}` }, (payload: { new: Partial<LiveAuction> }) =>
        setLive(payload.new),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [initial.id]);

  const minNext = a.bid_count === 0 ? a.current_price : a.current_price + increment(a.current_price);
  const leading = userId && a.leading_bidder_id === userId;
  const now = useNow();
  const live = a.status === "live" && (now === null || new Date(a.ends_at).getTime() > now);

  return (
    <div className="space-y-4 rounded-2xl border p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">{a.bid_count ? tr("Current bid", "أعلى مزايدة") : tr("Starting bid", "سعر البداية")}</p>
          <p className="text-3xl font-semibold tabular-nums">{formatEGP(a.current_price)}</p>
          <p className="text-xs text-muted-foreground">
            {a.bid_count} {tr("bids", "مزايدة")} · {a.bidder_count} {tr("bidders", "مزايد")}
            {a.reserve_price ? (a.current_price >= a.reserve_price ? tr(" · Reserve met", " · تم بلوغ الحد الأدنى") : tr(" · Reserve not met", " · لم يُبلغ الحد الأدنى")) : ""}
          </p>
        </div>
        <div className="text-end">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">{tr("Ends in", "ينتهي خلال")}</p>
          <Countdown endsAt={a.ends_at} className="text-lg font-semibold tabular-nums" />
          {a.extension_count > 0 && <p className="text-[11px] text-muted-foreground">{tr("Extended", "مُدّد")} {a.extension_count}×</p>}
        </div>
      </div>

      {leading && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success">{tr("You&apos;re the highest bidder", "أنت صاحب أعلى مزايدة")}</p>}

      {!live ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">{tr("This auction has ended.", "انتهى هذا المزاد.")}</p>
      ) : !userId ? (
        <a href={`/login?next=${encodeURIComponent(returnTo)}`} className="flex h-12 w-full items-center justify-center rounded-lg bg-primary font-medium text-primary-foreground">
          {tr("Sign in to bid", "سجّل الدخول للمزايدة")}
        </a>
      ) : isSeller ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">{tr("This is your listing.", "هذه قطعتك المعروضة.")}</p>
      ) : (
        <ActionForm action={placeBid}>
          <input type="hidden" name="auctionId" value={a.id} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">{leading ? tr("Raise your maximum bid (EGP)", "ارفع أقصى مزايدة لك (ج.م)") : tr("Your maximum bid (EGP)", "أقصى مزايدة لك (ج.م)")}</span>
            <Input name="amount" inputMode="decimal" required placeholder={tr(`${minNext / 100} or more`, `${minNext / 100} أو أكثر`)} className="h-11 text-base" />
          </label>
          <SubmitButton size="lg" className="h-12 w-full" pendingText={tr("Placing bid…", "جارٍ تسجيل المزايدة…")}>
            <Gavel /> {tr("Place bid", "زايد")}
          </SubmitButton>
          <p className="flex gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {tr(
              `We bid for you up to your maximum. While you lead, your max + ${feeBps / 100}% fee + delivery is held from your wallet and released instantly if you're outbid. Bids in the final 5 minutes extend the auction.`,
              `نزايد نيابةً عنك حتى الحد الأقصى. طالما أنت في المقدمة يُحجز الحد الأقصى + رسوم ${feeBps / 100}% + التوصيل من محفظتك، ويُفك فوراً إذا زايد عليك أحد. المزايدة في آخر 5 دقائق تمدّ المزاد.`,
            )}
          </p>
        </ActionForm>
      )}
    </div>
  );
}
