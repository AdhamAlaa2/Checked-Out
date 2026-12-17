import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Gavel, ShieldCheck } from "lucide-react";
import { LinkButton } from "@/components/ui/link-button";
import { ProductGrid } from "@/components/marketplace/product-card";
import { LiveAuctionCard } from "@/components/marketplace/live-auction-card";
import { CategoryDrawing } from "@/components/marketing/illustrations";
import { listLiveAuctions, listProducts } from "@/lib/queries";
import { formatEGP } from "@/lib/money";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";
import { sellHrefFor } from "@/lib/nav";

export default async function HomePage() {
  const [latest, gifts, abroad, live, session, { t, tr }] = await Promise.all([
    listProducts({ type: "fixed", sort: "newest" }),
    listProducts({ type: "fixed", gifts: true, sort: "newest" }),
    listProducts({ type: "fixed", proof: "abroad", sort: "newest" }),
    listLiveAuctions({ limit: 6 }),
    getSession(),
    getI18n(),
  ]);
  const h = t.home;
  const sellHref = sellHrefFor(session);

  return (
    <div className="container-page flex flex-col gap-10 py-6 md:gap-14 md:py-8">
      {/* Greeting */}
      <section>
        <p className="text-sm font-semibold text-muted-foreground">{h.overline}</p>
        <h1 className="mt-1 max-w-3xl font-display text-[2rem] leading-[1.05] text-balance sm:text-5xl">
          {h.titleA}
          <span className="text-primary">{h.titleB}</span>
        </h1>
      </section>

      {/* Stories: one circle per category, plus live auctions and how we check */}
      <section aria-label={h.categoriesTitle} className="-mx-4 -mt-4 sm:mx-0 md:-mt-6">
        <ul className="no-scrollbar flex gap-4 overflow-x-auto px-4 py-1 sm:gap-6 sm:px-0">
          <li className="shrink-0">
            <Link href="/auctions" className="group flex w-20 flex-col items-center gap-2 text-center text-xs font-semibold">
              <span className="story-ring flex size-20 items-center justify-center rounded-full p-[3px]">
                <span className="flex size-full items-center justify-center rounded-full border-[3px] border-background bg-foreground text-background">
                  <Gavel className="size-7" aria-hidden />
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="live-dot size-1.5 rounded-full bg-live" aria-hidden />
                {h.auctionsOverline}
              </span>
            </Link>
          </li>
          {h.categories.map(([slug, name]) => (
            <li key={slug} className="shrink-0">
              <Link href={`/shop?category=${slug}`} className="group flex w-20 flex-col items-center gap-2 text-center text-xs font-semibold">
                <span className="story-ring flex size-20 items-center justify-center rounded-full p-[3px]">
                  <span className="flex size-full items-center justify-center rounded-full border-[3px] border-background bg-card p-3 transition-transform group-hover:scale-95">
                    <CategoryDrawing kind={slug} className="max-w-[44px]" />
                  </span>
                </span>
                <span className="line-clamp-2">{name}</span>
              </Link>
            </li>
          ))}
          <li className="shrink-0">
            <Link href="/how-it-works" className="group flex w-20 flex-col items-center gap-2 text-center text-xs font-semibold">
              <span className="flex size-20 items-center justify-center rounded-full bg-border p-[3px]">
                <span className="flex size-full items-center justify-center rounded-full border-[3px] border-background bg-card text-success">
                  <ShieldCheck className="size-7" aria-hidden />
                </span>
              </span>
              <span className="line-clamp-2">{h.howWeCheck}</span>
            </Link>
          </li>
        </ul>
      </section>

      {/* Live auctions + trust panel */}
      <div className="flex flex-wrap items-start gap-6">
        <section className="min-w-0 flex-[999_1_620px]">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="inline-flex items-center gap-2.5 font-display text-2xl sm:text-3xl">
              <span className="live-dot size-2.5 rounded-full bg-live" aria-hidden />
              {tr("Live auctions", "مزادات مباشرة")}
            </h2>
            <Link href="/auctions" className="shrink-0 text-sm font-bold text-primary hover:underline">
              {tr("See all", "عرض الكل")} <ArrowRight className="inline size-4" aria-hidden />
            </Link>
          </div>
          {live.length ? (
            <div className="-mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 no-scrollbar sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
              {live.slice(0, 3).map((a, i) => (
                <div key={a.id} className="w-[62%] shrink-0 snap-start sm:w-auto">
                  <LiveAuctionCard auction={a} priority={i === 0} />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 flex flex-col items-center justify-center gap-3 rounded-[1.4rem] bg-foreground px-6 py-14 text-center text-background">
              <Gavel className="size-8 opacity-70" aria-hidden />
              <p className="text-lg font-bold">{tr("No live auctions right now", "لا توجد مزادات حالياً")}</p>
              <p className="max-w-sm text-sm text-background/70">{tr("New auctions open every week. Save items to your wishlist to get notified.", "مزادات جديدة تفتح كل أسبوع. احفظ القطع في المفضلة ليصلك إشعار.")}</p>
            </div>
          )}
        </section>

        <aside className="grid min-w-0 flex-[1_1_300px] gap-4">
          <div className="rounded-[1.4rem] bg-foreground p-6 text-background">
            <p className="text-lg font-extrabold leading-snug">{h.promisesTitle}</p>
            <ul className="mt-4 grid gap-3 text-sm font-medium">
              {h.promises.map(([title]) => (
                <li key={title} className="flex items-center gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Check className="size-4" aria-hidden />
                  </span>
                  {title}
                </li>
              ))}
            </ul>
            <Link href="/how-it-works" className="mt-5 inline-flex items-center gap-1 text-sm font-bold underline-offset-4 hover:underline">
              {h.howWeCheck} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>

          {latest.items.length > 0 && (
            <div className="hidden rounded-[1.4rem] border bg-card p-5 sm:block">
              <p className="font-extrabold">{h.latestTitle}</p>
              <ul className="mt-3 grid gap-3">
                {latest.items.slice(0, 3).map((p) => (
                  <li key={p.id}>
                    <Link href={`/products/${p.slug}`} className="group flex items-center gap-3">
                      <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                        {p.primary_image_url && <Image src={p.primary_image_url} alt="" fill sizes="56px" className="object-cover" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1 text-sm font-bold group-hover:text-primary">{p.title}</span>
                        <span className="line-clamp-1 text-xs text-muted-foreground">{[p.brand?.name, p.size_label].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="shrink-0 text-sm font-extrabold tabular-nums">{formatEGP(p.price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {/* Just checked in */}
      <section>
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl">{h.latestTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{h.latestSub}</p>
          </div>
          <Link href="/shop?sort=newest" className="shrink-0 text-sm font-bold text-primary hover:underline">{h.latestAll}</Link>
        </div>
        {latest.items.length ? (
          <ProductGrid products={latest.items.slice(0, 8)} />
        ) : (
          <div className="rounded-[1.4rem] border border-dashed bg-card p-12 text-center">
            <p className="text-xl font-extrabold">{h.latestEmptyTitle}</p>
            <p className="mt-2 text-sm text-muted-foreground">{h.latestEmptySub}</p>
          </div>
        )}
      </section>

      {/* Gifts */}
      {gifts.items.length > 0 && (
        <section aria-labelledby="gifts-title">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 id="gifts-title" className="font-display text-2xl sm:text-3xl">{tr("Gifts they'll love", "هدايا ستعجبهم")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{tr("New or like new, with tags or a receipt. Gift wrap and a note at checkout.", "جديدة أو كالجديدة، بتيكت أو فاتورة. تغليف هدية وكارت عند الدفع.")}</p>
            </div>
            <Link href="/shop?gifts=1" className="shrink-0 text-sm font-bold text-primary hover:underline">{tr("All gifts", "كل الهدايا")}</Link>
          </div>
          <ProductGrid products={gifts.items.slice(0, 4)} />
        </section>
      )}

      {/* Bought abroad */}
      {abroad.items.length > 0 && (
        <section aria-labelledby="abroad-title">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 id="abroad-title" className="font-display text-2xl sm:text-3xl">{tr("Bought abroad", "مشتراة من الخارج")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{tr("Brought back from trips, with the store receipt to show for it.", "قطع جاءت من السفر، ومعها فاتورة المحل.")}</p>
            </div>
            <Link href="/shop?proof=abroad" className="shrink-0 text-sm font-bold text-primary hover:underline">{tr("See all", "عرض الكل")}</Link>
          </div>
          <ProductGrid products={abroad.items.slice(0, 4)} />
        </section>
      )}

      {/* Sell */}
      <section className="grid gap-8 rounded-[1.6rem] bg-primary p-6 text-primary-foreground sm:p-10 md:grid-cols-2">
        <div>
          <h2 className="font-display text-3xl leading-tight sm:text-4xl">{h.sellTitle}</h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-primary-foreground/85 sm:text-base">{h.sellBody}</p>
          <LinkButton href={sellHref} size="lg" className="mt-6 h-12 bg-card px-6 font-bold text-foreground hover:bg-card/90">
            {h.sellCta} <ArrowRight />
          </LinkButton>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2">
          {h.sellSteps.map(([title, desc], i) => (
            <li key={title} className="rounded-2xl bg-white/12 p-4">
              <span className="flex size-8 items-center justify-center rounded-full bg-card text-sm font-extrabold text-foreground">{i + 1}</span>
              <p className="mt-3 font-bold">{title}</p>
              <p className="mt-1 text-sm leading-relaxed text-primary-foreground/80">{desc}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
