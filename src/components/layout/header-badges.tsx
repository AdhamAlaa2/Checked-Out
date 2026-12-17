"use client";
import Link from "next/link";
import { Bell, ShoppingBag } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/config";
import { useLiveCounts } from "./live-counts";

/** Notification bell (all sizes) and bag (desktop; phones use the tab bar). */
export function HeaderBadges({ initialCart, initialUnread }: { initialCart: number; initialUnread: number }) {
  const { t } = useI18n();
  const live = useLiveCounts();
  const cart = live?.cart ?? initialCart;
  const unread = live?.unread ?? initialUnread;
  return (
    <>
      <Link
        href="/account/notifications"
        className="relative inline-flex size-9 items-center justify-center rounded-lg hover:bg-muted"
        aria-label={fmt(t.common.notificationsUnread, { n: unread })}
      >
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute end-1.5 top-1.5 size-2 rounded-full bg-destructive" />}
      </Link>
      <Link href="/cart" className="relative hidden size-9 items-center justify-center rounded-lg hover:bg-muted md:inline-flex" aria-label={fmt(t.common.cartCount, { n: cart })}>
        <ShoppingBag className="size-5" />
        {cart > 0 && (
          <span className="absolute -end-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-foreground text-[10px] font-semibold text-background">
            {cart}
          </span>
        )}
      </Link>
    </>
  );
}
