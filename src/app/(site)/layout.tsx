import { SiteHeader, getHeaderCounts } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { BottomNav } from "@/components/layout/bottom-nav";
import { LiveCountsProvider } from "@/components/layout/live-counts";
import { getSession } from "@/lib/auth";
import { sellHrefFor } from "@/lib/nav";

/** Customer-facing shell: store header, footer and (on phones) the tab bar. Staff/admin use the workspace shell. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [session, { cartCount, unread }] = await Promise.all([getSession(), getHeaderCounts()]);
  return (
    <LiveCountsProvider userId={session?.userId ?? null} initialCart={cartCount} initialUnread={unread}>
      <SiteHeader />
      <div id="main" className="flex-1">{children}</div>
      <SiteFooter />
      {/* room for the fixed tab bar on phones */}
      <div className="h-[calc(5.5rem+env(safe-area-inset-bottom))] md:hidden" aria-hidden />
      <BottomNav signedIn={!!session} sellHref={sellHrefFor(session)} />
    </LiveCountsProvider>
  );
}
