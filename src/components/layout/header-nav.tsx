"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { MAIN_LINKS } from "@/lib/nav";
import { useI18n } from "@/i18n/client";

const pill = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors";

/** Desktop primary navigation: a row of pills, the current one filled in. Auctions carry a live dot. */
export function HeaderNav() {
  const { t } = useI18n();
  const path = usePathname();
  const params = useSearchParams();
  const isActive = (m: (typeof MAIN_LINKS)[number]["match"]) =>
    path.startsWith(m.path) && (!("param" in m) || params.get(m.param[0]) === m.param[1]);
  const items = [
    { href: "/", label: t.nav.home, active: path === "/", live: false },
    ...MAIN_LINKS.map((l) => ({ href: l.href, label: t.nav[l.key], active: isActive(l.match), live: l.key === "auctions" })),
  ];

  return (
    <nav className="no-scrollbar hidden items-center gap-1.5 overflow-x-auto md:flex" aria-label={t.nav.main}>
      {items.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.active ? "page" : undefined}
          className={cn(pill, l.active ? "bg-foreground text-background" : "text-foreground hover:bg-muted")}
        >
          {l.live && <span className="live-dot size-2 rounded-full bg-live" aria-hidden />}
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

/** Fallback (no active state) while search params load. */
export function HeaderNavFallback() {
  const { t } = useI18n();
  return (
    <nav className="hidden items-center gap-1.5 md:flex" aria-label={t.nav.main}>
      <Link href="/" className={cn(pill, "hover:bg-muted")}>{t.nav.home}</Link>
      {MAIN_LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={cn(pill, "hover:bg-muted")}>{t.nav[l.key]}</Link>
      ))}
    </nav>
  );
}
