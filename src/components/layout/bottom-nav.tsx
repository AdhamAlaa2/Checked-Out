"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, ShoppingBag, Tag, User } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { useLiveCounts } from "./live-counts";

/** App-style tab bar for phones (hidden from md up). */
export function BottomNav({ signedIn, sellHref }: { signedIn: boolean; sellHref: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const cart = useLiveCounts()?.cart ?? 0;
  const tabs = [
    { href: "/", label: t.nav.home, Icon: Home, active: pathname === "/" },
    { href: "/shop", label: t.nav.shopTab, Icon: LayoutGrid, active: pathname.startsWith("/shop") || pathname.startsWith("/products") || pathname.startsWith("/auctions") },
    { href: sellHref, label: t.nav.sell, Icon: Tag, active: pathname.startsWith("/sell") },
    { href: signedIn ? "/cart" : "/login?next=/cart", label: t.nav.bag, Icon: ShoppingBag, active: pathname.startsWith("/cart") || pathname.startsWith("/checkout"), badge: signedIn ? cart : 0 },
    { href: signedIn ? "/account" : "/login", label: t.nav.accountTab, Icon: User, active: pathname.startsWith("/account") || pathname === "/login" || pathname === "/signup" },
  ];
  return (
    <nav
      aria-label={t.nav.main}
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 rounded-full bg-foreground/95 text-background shadow-lg backdrop-blur md:hidden"
    >
      <ul className="grid h-16 grid-cols-5 px-1">
        {tabs.map(({ href, label, Icon, active, badge }) => (
          <li key={label}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn("flex h-full flex-col items-center justify-center gap-0.5 text-[10px]", active ? "font-bold text-background" : "text-background/65")}
            >
              <span className={cn("relative flex h-7 w-11 items-center justify-center rounded-full", active && "bg-background text-foreground")}>
                <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                {!!badge && (
                  <span className="absolute -end-2 -top-1.5 flex size-4 items-center justify-center rounded-full bg-live text-[10px] font-semibold text-live-foreground">
                    {badge}
                  </span>
                )}
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
