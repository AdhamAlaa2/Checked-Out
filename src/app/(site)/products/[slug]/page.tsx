import { SellerRating } from "@/components/marketplace/seller-rating";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BadgeCheck, Heart, History, Ruler, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { getProductBySlug, getSettingNumber } from "@/lib/queries";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEGP, formatMm, mmToCm } from "@/lib/money";
import { getI18n } from "@/i18n/server";
import { label } from "@/i18n/label";
import { toggleWishlist } from "@/lib/actions/shop";
import { ProductGallery } from "@/components/marketplace/product-gallery";
import { QualityStars } from "@/components/marketplace/quality-stars";
import { CheckedBadge, GiftReadyBadge, OriginalPrice, ProofBadge } from "@/components/marketplace/trust-labels";
import { isGiftReady } from "@/lib/trust";
import { BuyBox } from "@/components/marketplace/buy-box";
import { StickyBuyBar } from "@/components/marketplace/sticky-buy-bar";
import { BidPanel } from "@/components/marketplace/bid-panel";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Separator } from "@/components/ui/separator";

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProductBySlug(slug);
  const { tr } = await getI18n();
  if (!data) return { title: tr("Item not found", "القطعة غير موجودة") };
  const p = data.product;
  return {
    title: `${p.brand?.name ?? ""} ${p.title}`.trim(),
    description: tr(
      `Condition-checked ${p.brand?.name ?? ""} ${p.title}. Quality ${p.quality_score}/5. ${formatEGP(p.price)}.`,
      `${p.brand?.name ?? ""} ${p.title} مفحوصة الحالة. الحالة ${p.quality_score}/5. ${formatEGP(p.price)}.`,
    ),
    openGraph: { images: p.primary_image_url ? [p.primary_image_url] : [] },
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const data = await getProductBySlug(slug);
  if (!data) notFound();
  const { product: p, images, measurements, authReport, qualityReport, defects, events, seller, auction, premiumSeller } = data;
  const session = await getSession();
  const { tr, t, locale, dl } = await getI18n();
  const catName = p.category ? (locale === "ar" && p.category.name_ar ? p.category.name_ar : p.category.name) : null;
  const feeBps = await getSettingNumber("buyer_fee_bps", 500);

  let wishlisted = false;
  if (session) {
    const supabase = await createClient();
    const { data: w } = await supabase.from("wishlists").select("product_id").eq("user_id", session.userId).eq("product_id", p.id).maybeSingle();
    wishlisted = Boolean(w);
  }

  const returnTo = `/products/${p.slug}`;
  const available = p.status === "listed";
  const isOwn = session?.userId === p.seller_id;
  // Our valuation is shown only when it is above what the buyer pays now (a deal), never when the seller priced higher.
  const askingNow = p.listing_type === "auction" && auction ? auction.current_price : p.price;
  const valuation = p.recommended_price && askingNow && p.recommended_price > askingNow ? p.recommended_price : null;
  const valuationBox = valuation && askingNow && (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-success/30 bg-success/5 px-4 py-3 text-sm">
      <div>
        <p className="font-medium">{tr("Checked Out valuation", "تقييم Checked Out")}</p>
        <p className="text-xs text-muted-foreground">{tr("What our specialists priced this item at after inspection.", "السعر الذي حدده خبراؤنا بعد الفحص.")}</p>
      </div>
      <div className="text-end">
        <p className="font-semibold tabular-nums line-through decoration-muted-foreground/60">{formatEGP(valuation)}</p>
        <p className="text-xs font-medium text-success">
          {tr("You save", "توفّر")} {formatEGP(valuation - askingNow)} ({Math.round(((valuation - askingNow) / valuation) * 100)}%)
        </p>
      </div>
    </div>
  );

  return (
    <div className="container-page py-6 lg:py-10">
      <nav className="mb-4 text-xs text-muted-foreground" aria-label={tr("Breadcrumb", "مسار التصفح")}>
        <Link href="/shop" className="hover:text-foreground">{tr("Shop", "المتجر")}</Link>
        {p.category && (<> / <Link href={`/shop?category=${p.category.slug}`} className="hover:text-foreground">{catName}</Link></>)}
        {p.brand && (<> / <Link href={`/shop?brand=${p.brand.slug}`} className="hover:text-foreground">{p.brand.name}</Link></>)}
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <ProductGallery images={images} title={p.title} />

        <div className="space-y-6">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">{p.brand?.name}</p>
            <h1 dir="auto" className="mt-1 font-display text-3xl leading-tight tracking-tight sm:text-4xl">{p.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <CheckedBadge />
              <ProofBadge level={p.proof_level} />
              {p.listing_type !== "auction" && isGiftReady(p) && <GiftReadyBadge />}
              <QualityStars score={p.quality_score} />
              {p.condition_grade && <span className="text-sm text-muted-foreground">· {label(t, "condition", p.condition_grade)}</span>}
              {p.status !== "listed" && p.status !== "in_auction" && <StatusBadge status={p.status} />}
            </div>
          </div>

          {p.listing_type === "auction" && auction ? (
            <BidPanel
              initial={auction}
              userId={session?.userId ?? null}
              isSeller={isOwn}
              feeBps={feeBps}
              returnTo={returnTo}
            />
          ) : null}
          {p.listing_type === "auction" && auction ? valuationBox : (
            <div className="space-y-4">
              <div>
                <p className="flex items-baseline gap-3 text-3xl font-semibold tabular-nums">{formatEGP(p.price)}<OriginalPrice original={p.original_price} price={p.price} className="text-base font-medium" /></p>
                <p className="text-xs text-muted-foreground">{tr(`+ ${feeBps / 100}% buyer protection fee and delivery, shown at checkout`, `+ رسوم حماية المشتري ${feeBps / 100}% والتوصيل، تظهر عند الدفع`)}</p>
              </div>
              {valuationBox}
              {isOwn ? (
                <p className="rounded-lg bg-muted px-3 py-2 text-sm">{tr("This is your listing.", "هذه قطعتك المعروضة.")}</p>
              ) : (
                <div id="buy-box">
                  <BuyBox productId={p.id} returnTo={returnTo} disabled={!available} />
                  {available && p.price && <StickyBuyBar productId={p.id} price={p.price} returnTo={returnTo} targetId="buy-box" />}
                </div>
              )}
            </div>
          )}

          <Link href="/promise" className="flex items-start gap-3 rounded-2xl bg-success/10 p-4 text-sm hover:bg-success/15">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
            <span>
              <span className="block font-semibold">{tr("Money-back protected", "محمية باسترداد أموالك")}</span>
              <span className="text-muted-foreground">{tr("Not as described? Return it and get your money back. See how our checks work.", "ليست كما وُصفت؟ أرجعها واسترد أموالك. اعرف كيف نفحص.")}</span>
            </span>
          </Link>

          <form action={toggleWishlist}>
            <input type="hidden" name="productId" value={p.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <button className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground" type="submit">
              <Heart className={wishlisted ? "size-4 fill-foreground text-foreground" : "size-4"} />
              {wishlisted ? tr("Saved to wishlist", "محفوظة في المفضلة") : tr("Save to wishlist", "احفظ في المفضلة")}
            </button>
          </form>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl border p-5 text-sm sm:grid-cols-3">
            {[
              [tr("Size", "المقاس"), p.size_label],
              [tr("Fit", "القَصّة"), p.fit ? label(t, "fit", p.fit) : null],
              [tr("Material", "الخامة"), p.material],
              [tr("Colour", "اللون"), p.color],
              [tr("Category", "الفئة"), catName],
              [tr("SKU", "كود القطعة"), p.sku],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v || "—"}</dd>
              </div>
            ))}
          </dl>

          <div className="flex items-start gap-3 rounded-2xl bg-muted/50 p-4 text-sm">
            <Truck className="mt-0.5 size-4 shrink-0" />
            <p>
              {tr("Ships from our Cairo studio in 24–48h to ", "تُشحن من الاستوديو في القاهرة خلال 24–48 ساعة إلى ")}
              <strong>{tr("Cairo, Sheikh Zayed and 6th of October", "القاهرة والشيخ زايد و6 أكتوبر")}</strong>.{" "}
              {tr("72-hour buyer protection: if it isn't as described, we refund you.", "حماية المشتري لمدة 72 ساعة: إذا لم تكن كما هو موصوف نرد لك فلوسك.")}
              {premiumSeller && (
                <span className="mt-1 block font-medium text-success">
                  {tr("Premium seller: half-price delivery on this item.", "بائع مميز: التوصيل بنصف السعر لهذه القطعة.")}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-14 grid gap-10 lg:grid-cols-2">
        {/* Measurements */}
        <section aria-labelledby="measurements">
          <h2 id="measurements" className="flex items-center gap-2 text-lg font-semibold"><Ruler className="size-5" /> {tr("Exact measurements", "المقاسات بالضبط")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{tr("Measured flat by our quality team, in millimetres.", "مقاسة وهي مفرودة بواسطة فريق الجودة، بالمليمتر.")}</p>
          {measurements.length ? (
            <table className="mt-4 w-full text-sm">
              <tbody>
                {measurements.map((m) => (
                  <tr key={m.name} className="border-b last:border-0">
                    <th scope="row" className="py-2.5 text-start font-normal text-muted-foreground">{label(t, "measurement", m.name)}</th>
                    <td className="py-2.5 text-end font-medium tabular-nums">{formatMm(m.value_mm)}</td>
                    <td className="w-20 py-2.5 text-end text-xs text-muted-foreground tabular-nums">{mmToCm(m.value_mm)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">{tr("No measurements recorded.", "لا توجد مقاسات مسجلة.")}</p>
          )}
        </section>

        {/* Authentication */}
        <section aria-labelledby="auth">
          <h2 id="auth" className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="size-5" /> {tr("Proof check", "فحص الإثبات")}</h2>
          <div className="mt-4 space-y-3 rounded-2xl border p-5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {p.proof_level && p.proof_level !== "none" ? <ProofBadge level={p.proof_level} /> : <span className="font-medium">{tr("No purchase papers", "بدون أوراق شراء")}</span>}
              {p.purchase_country && <span className="text-muted-foreground">· {tr("Bought in", "مشتراة من")} {p.purchase_country}</span>}
            </div>
            <p className="text-muted-foreground">
              {p.proof_level && p.proof_level !== "none"
                ? tr("Our team looked at the papers that came with this item. Personal details are never shown.", "فريقنا اطّلع على الأوراق المرفقة بهذه القطعة. لا نعرض أي بيانات شخصية.")
                : tr("The seller had no receipt or tags. We still checked the condition, and the money-back promise still applies.", "لم يكن مع البائع فاتورة أو تيكت. فحصنا الحالة، وضمان استرداد الأموال ما زال سارياً.")}
            </p>
            {authReport && authReport.methods?.length > 0 && (
              <p className="text-muted-foreground">{tr("Checked:", "تم فحص:")} {authReport.methods.map((x: string) => label(t, "methods", x)).join(locale === "ar" ? "، " : ", ")}</p>
            )}
            {authReport && <p className="text-xs text-muted-foreground">{tr("Checked on", "تاريخ الفحص")} {new Date(authReport.created_at).toLocaleDateString(dl, { dateStyle: "medium" })}</p>}
          </div>
        </section>

        {/* Condition */}
        <section aria-labelledby="condition">
          <h2 id="condition" className="text-lg font-semibold">{tr("Condition report", "تقرير الحالة")}</h2>
          {qualityReport && (
            <div className="mt-4 space-y-3 text-sm">
              <QualityStars score={Number(qualityReport.quality_score)} size="lg" />
              <p dir="auto">{qualityReport.condition_summary}</p>
            </div>
          )}
          <h3 className="mt-6 flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4" /> {tr("Flaws", "العيوب")} ({defects.length})</h3>
          {defects.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {defects.map((d) => (
                <li key={d.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                  <span dir="auto"><span className="font-medium">{d.location}</span> — {d.description}</span>
                  <StatusBadge status={d.severity} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{tr("No flaws found.", "لا توجد عيوب.")}</p>
          )}
        </section>

        {/* History + seller */}
        <section aria-labelledby="history">
          <h2 id="history" className="flex items-center gap-2 text-lg font-semibold"><History className="size-5" /> {tr("Item history", "سجل القطعة")}</h2>
          <ol className="mt-4 space-y-3 border-s ps-5 text-sm">
            {events.map((e, i) => (
              <li key={i} className="relative">
                <span className="absolute -start-[25px] top-1.5 size-2 rounded-full bg-foreground" />
                <span className="font-medium">{label(t, "events", e.event_type)}</span>
                <span className="ms-2 text-xs text-muted-foreground">{new Date(e.created_at).toLocaleDateString(dl, { dateStyle: "medium" })}</span>
              </li>
            ))}
          </ol>
          {seller && (
            <>
              <Separator className="my-6" />
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted font-semibold">{seller.name?.[0] ?? "S"}</div>
                <div className="text-sm">
                  <p className="font-medium">
                    {seller.name} {seller.is_verified && <BadgeCheck className="inline size-4 text-success" aria-label={tr("Verified seller", "بائع موثّق")} />}
                    {premiumSeller && (
                      <span className="ms-2 inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-semibold">
                        <Sparkles className="size-3" aria-hidden /> {tr("Premium seller", "بائع مميز")}
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    <SellerRating rating={seller.seller_rating == null ? null : Number(seller.seller_rating)} sales={seller.seller_sales_count} problems={seller.seller_problem_count ?? 0} />
                    {seller.city ? ` · ${seller.city}` : ""} · {tr("since", "منذ")} {new Date(seller.member_since).getFullYear()}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {tr("Rating from our checks: clean sales raise it, fakes and wrong descriptions lower it.", "التقييم من فحوصاتنا: البيع السليم يرفعه، والتقليد والوصف الخاطئ يخفضانه.")}{" "}
                    <Link href="/promise#rating" className="underline">{tr("How it works", "كيف يعمل")}</Link>
                  </p>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {p.description && (
        <section className="mt-12 max-w-3xl">
          <h2 className="text-lg font-semibold">{tr("Description", "الوصف")}</h2>
          <p dir="auto" className="mt-3 whitespace-pre-line text-sm text-muted-foreground">{p.description}</p>
        </section>
      )}
    </div>
  );
}
