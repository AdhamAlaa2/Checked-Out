import Link from "next/link";
import { fmt } from "@/i18n/config";
import { getDict } from "@/i18n/server";
import { Logo } from "./logo";
import { LanguageSwitch } from "./language-switch";

export async function SiteFooter() {
  const t = await getDict();
  const cols = [
    { title: t.nav.footerShop, links: [[t.nav.allItems, "/shop"], [t.nav.auctions, "/auctions"], [t.nav.luxury, "/shop?tier=luxury"], [t.nav.sneakers, "/shop?category=sneakers"]] },
    { title: t.nav.footerSell, links: [[t.nav.howItWorks, "/sell"], [t.nav.membership, "/seller/subscription"], [t.nav.submitItem, "/seller/submit"]] },
    { title: t.nav.footerHelp, links: [[t.nav.authentication, "/promise"], [t.nav.deliveryAreas, "/how-it-works#delivery"], [t.nav.support, "/account/support"]] },
  ];
  return (
    <footer className="mt-12 border-t bg-card md:mt-16">
      <div className="container-page grid grid-cols-2 gap-x-6 gap-y-8 py-10 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-10 md:py-14">
        <div className="col-span-2 space-y-4 md:col-span-1">
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">{t.nav.footerTagline}</p>
          <LanguageSwitch />
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h3 className="text-sm font-bold">{c.title}</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {c.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="hover:text-primary">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container-page overflow-hidden pb-4">
        <Logo size="xl" />
      </div>
      <div className="container-page flex flex-col gap-2 border-t py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between">
        <p>{fmt(t.nav.copyright, { year: new Date().getFullYear() })}</p>
        <p>{t.nav.pricesNote}</p>
      </div>
    </footer>
  );
}
