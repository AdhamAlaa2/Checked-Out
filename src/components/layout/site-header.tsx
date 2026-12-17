import Link from "next/link";
import { cache, Suspense } from "react";
import { Heart, Search } from "lucide-react";
import { getSession, hasRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
import { AccountMenu } from "./account-menu";
import { HeaderNav, HeaderNavFallback } from "./header-nav";
import { MAIN_LINKS, sellHrefFor } from "@/lib/nav";
import { LinkButton } from "@/components/ui/link-button";
import { LanguageSwitch } from "./language-switch";
import { HeaderBadges } from "./header-badges";
import { getDict } from "@/i18n/server";

/** Bag and unread-notification counts for the signed-in visitor (one query per request). */
export const getHeaderCounts = cache(async () => {
  const session = await getSession();
  let cartCount = 0;
  let unread = 0;
  if (session) {
    const supabase = await createClient();
    const [cart, notes] = await Promise.all([
      supabase
        .from("cart_items")
        .select("product_id, product:products!inner(status)", { count: "exact", head: true })
        .eq("user_id", session.userId)
        .in("product.status", ["listed", "reserved"]),
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", session.userId).is("read_at", null),
    ]);
    cartCount = cart.count ?? 0;
    unread = notes.count ?? 0;
  }
  return { cartCount, unread };
});

export async function SiteHeader() {
  const [session, t, { cartCount, unread }] = await Promise.all([getSession(), getDict(), getHeaderCounts()]);

  const sellHref = sellHrefFor(session);
  const isMember = !!session?.hasActiveSubscription;
  // Mobile menu: the same main links, then selling and account shortcuts.
  const links: { href: string; label: string }[] = [
    { href: "/shop", label: t.nav.shopAll },
    ...MAIN_LINKS.map((l) => ({ href: l.href, label: t.nav[l.key] })),
    { href: "/shop?category=bags", label: t.nav.bags },
    { href: "/shop?category=accessories", label: t.nav.accessories },
    { href: sellHref, label: isMember ? t.nav.sellItem : t.nav.sellWithUs },
    { href: "/how-it-works", label: t.nav.howItWorks },
  ];
  if (session) {
    links.push({ href: "/account", label: t.nav.buyingAccount });
    links.push(session.isSeller ? { href: "/seller", label: t.nav.sellingStudio } : { href: "/seller/subscription", label: t.nav.startSelling });
    if (session.isStaff) links.push({ href: "/staff", label: t.nav.staffTools });
    if (hasRole(session, "admin")) links.push({ href: "/admin", label: t.nav.admin });
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      <div className="container-page flex h-16 items-center gap-2 sm:gap-4">
        <MobileNav links={links} />
        <Logo className="shrink-0" />
        <form action="/shop" className="mx-2 hidden max-w-xl flex-1 md:block" role="search">
          <label className="relative block">
            <span className="sr-only">{t.common.search}</span>
            <Search className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              name="q"
              placeholder={t.common.searchPlaceholder}
              className="h-11 w-full rounded-full border-2 border-transparent bg-muted ps-11 pe-4 text-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:bg-card"
            />
          </label>
        </form>
        <div className="ms-auto flex items-center gap-0.5 sm:gap-1">
          <LanguageSwitch className="me-1 hidden lg:block" />
          <LanguageSwitch compact className="lg:hidden" />
          <LinkButton href={sellHref} size="sm" className="mx-1 hidden h-10 px-5 font-bold md:inline-flex">
            + {isMember ? t.nav.sellItem : t.nav.sell}
          </LinkButton>
          <Link href="/shop" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-muted md:hidden" aria-label={t.common.search}>
            <Search className="size-5" />
          </Link>
          {session ? (
            <>
              <Link href="/account/wishlist" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-muted" aria-label={t.common.wishlist}>
                <Heart className="size-5" />
              </Link>
              <HeaderBadges initialCart={cartCount} initialUnread={unread} />
              <AccountMenu
                name={session.profile?.full_name ?? t.common.myAccount}
                email={session.email}
                isSeller={session.isSeller}
                isStaff={session.isStaff}
                isAdmin={hasRole(session, "admin")}
              />
            </>
          ) : (
            <>
              <LinkButton href="/login" variant="ghost" size="sm" className="h-10 px-4 font-semibold">{t.common.signIn}</LinkButton>
              <LinkButton href="/signup" size="sm" variant="secondary" className="hidden h-10 px-4 font-semibold sm:inline-flex">{t.common.join}</LinkButton>
            </>
          )}
        </div>
      </div>
      <div className="container-page hidden pb-3 md:block">
        <Suspense fallback={<HeaderNavFallback />}>
          <HeaderNav />
        </Suspense>
      </div>
    </header>
  );
}
