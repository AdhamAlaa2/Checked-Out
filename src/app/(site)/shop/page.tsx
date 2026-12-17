import type { Metadata } from "next";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { ProductGrid } from "@/components/marketplace/product-card";
import { EmptyState } from "@/components/marketplace/empty-state";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CONDITION_LABELS } from "@/lib/labels";
import { getI18n } from "@/i18n/server";
import { label } from "@/i18n/label";
import { fmt } from "@/i18n/config";
import { toPiasters } from "@/lib/money";
import { getTaxonomy, listProducts, PAGE_SIZE, type ProductFilters } from "@/lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getI18n();
  return { title: tr("Shop checked pre-owned fashion", "تسوّق أزياء مستعملة مفحوصة") };
}

const str = (v: string | string[] | undefined) => (typeof v === "string" && v.length ? v : undefined);

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const sp = await searchParams;
  const { tr, t, locale } = await getI18n();
  const catName = (c: { name: string; name_ar?: string | null }) => (locale === "ar" && c.name_ar ? c.name_ar : c.name);
  const filters: ProductFilters = {
    q: str(sp.q),
    category: str(sp.category),
    brand: str(sp.brand),
    tier: str(sp.tier),
    size: str(sp.size),
    condition: str(sp.condition),
    minQuality: Number(str(sp.minQuality)) || undefined,
    minPrice: toPiasters(str(sp.minPrice) ?? null) ?? undefined,
    maxPrice: toPiasters(str(sp.maxPrice) ?? null) ?? undefined,
    type: str(sp.type) === "auction" ? "auction" : str(sp.type) === "fixed" ? "fixed" : undefined,
    gifts: str(sp.gifts) === "1" || undefined,
    proof: str(sp.proof) === "abroad" ? "abroad" : undefined,
    sort: (str(sp.sort) as ProductFilters["sort"]) ?? "newest",
    page: Number(str(sp.page)) || 1,
  };
  const [{ items, total }, { brands, categories }] = await Promise.all([listProducts(filters), getTaxonomy()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeCat = categories.find((c) => c.slug === filters.category);
  const heading = filters.q
    ? tr(`Results for “${filters.q}”`, `نتائج «${filters.q}»`)
    : filters.gifts ? tr("Gifts", "هدايا")
    : filters.proof === "abroad" ? tr("Bought abroad", "مشتراة من الخارج")
    : (activeCat && catName(activeCat)) ?? (filters.type === "auction" ? t.nav.auctions : str(sp.sort) === "newest" && !filters.category ? t.nav.newIn : t.nav.shopAll);
  const CHIPS = [
    { label: tr("All", "الكل"), href: "/shop", active: !filters.category },
    ...["men", "women", "shoes", "bags", "accessories"].map((slug) => ({
      label: (() => { const c = categories.find((x) => x.slug === slug); return c ? catName(c) : slug; })(),
      href: `/shop?category=${slug}`,
      active: filters.category === slug || categories.find((c) => c.slug === filters.category)?.parent_id === categories.find((c) => c.slug === slug)?.id,
    })),
  ];
  const topCats = categories.filter((c) => !c.parent_id);
  const pageHref = (p: number) => {
    const q = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    q.set("page", String(p));
    return `/shop?${q}`;
  };

  const formKey = JSON.stringify(sp);
  const filterForm = (idp: string) => (
    <form key={formKey} className="space-y-5" action="/shop">
      {filters.q && <input type="hidden" name="q" value={filters.q} />}
      {filters.gifts && <input type="hidden" name="gifts" value="1" />}
      {filters.proof && <input type="hidden" name="proof" value={filters.proof} />}
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}category`}>{tr("Category", "الفئة")}</label>
        <NativeSelect id={`${idp}category`} name="category" defaultValue={filters.category ?? ""}>
          <option value="">{tr("All", "الكل")}</option>
          {topCats.map((c) => (
            <optgroup key={c.id} label={catName(c)}>
              <option value={c.slug}>{tr(`All ${c.name}`, `كل ${catName(c)}`)}</option>
              {categories.filter((s) => s.parent_id === c.id).map((s) => (
                <option key={s.id} value={s.slug}>{catName(s)}</option>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}brand`}>{tr("Brand", "الماركة")}</label>
        <NativeSelect id={`${idp}brand`} name="brand" defaultValue={filters.brand ?? ""}>
          <option value="">{tr("All brands", "كل الماركات")}</option>
          {brands.map((b) => <option key={b.id} value={b.slug}>{b.name}</option>)}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}tier`}>{tr("Tier", "الفئة السعرية")}</label>
        <NativeSelect id={`${idp}tier`} name="tier" defaultValue={filters.tier ?? ""}>
          <option value="">{tr("Any", "أي")}</option>
          <option value="mainstream">{label(t, "tier", "mainstream")}</option>
          <option value="premium">{label(t, "tier", "premium")}</option>
          <option value="luxury">{label(t, "tier", "luxury")}</option>
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}size`}>{tr("Size", "المقاس")}</label>
        <Input id={`${idp}size`} name="size" placeholder={tr("e.g. M, 32, 43", "مثلاً M أو 32 أو 43")} defaultValue={filters.size ?? ""} />
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}condition`}>{tr("Condition", "الحالة")}</label>
        <NativeSelect id={`${idp}condition`} name="condition" defaultValue={filters.condition ?? ""}>
          <option value="">{tr("Any", "أي")}</option>
          {Object.keys(CONDITION_LABELS).map((k) => <option key={k} value={k}>{label(t, "condition", k)}</option>)}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}minQuality`}>{tr("Min. quality score", "أقل درجة حالة")}</label>
        <NativeSelect id={`${idp}minQuality`} name="minQuality" defaultValue={String(filters.minQuality ?? "")}>
          <option value="">{tr("Any", "أي")}</option>
          {[3, 3.5, 4, 4.5, 5].map((n) => <option key={n} value={n}>{tr(`${n}+ stars`, `${n}+ نجوم`)}</option>)}
        </NativeSelect>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}minPrice`}>{tr("Min EGP", "من (ج.م)")}</label>
          <Input id={`${idp}minPrice`} name="minPrice" inputMode="numeric" defaultValue={str(sp.minPrice) ?? ""} />
        </div>
        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}maxPrice`}>{tr("Max EGP", "إلى (ج.م)")}</label>
          <Input id={`${idp}maxPrice`} name="maxPrice" inputMode="numeric" defaultValue={str(sp.maxPrice) ?? ""} />
        </div>
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}type`}>{tr("Listing", "نوع العرض")}</label>
        <NativeSelect id={`${idp}type`} name="type" defaultValue={filters.type ?? ""}>
          <option value="">{tr("Buy now & auctions", "شراء فوري ومزادات")}</option>
          <option value="fixed">{tr("Buy now", "شراء فوري")}</option>
          <option value="auction">{t.nav.auctions}</option>
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider" htmlFor={`${idp}sort`}>{tr("Sort", "الترتيب")}</label>
        <NativeSelect id={`${idp}sort`} name="sort" defaultValue={filters.sort}>
          <option value="newest">{tr("Newest", "الأحدث")}</option>
          <option value="price_asc">{tr("Price: low to high", "السعر: من الأقل")}</option>
          <option value="price_desc">{tr("Price: high to low", "السعر: من الأعلى")}</option>
          <option value="quality">{tr("Highest quality", "الأعلى جودة")}</option>
        </NativeSelect>
      </div>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1">{tr("Apply", "تطبيق")}</Button>
        <Link href="/shop" className="inline-flex h-8 items-center px-3 text-sm text-muted-foreground hover:text-foreground">{tr("Reset", "مسح")}</Link>
      </div>
    </form>
  );

  return (
    <div className="container-page py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl tracking-tight sm:text-5xl">{heading}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{tr(`${total.toLocaleString("en")} ${total === 1 ? "item" : "items"}, every one checked and measured`, `${total.toLocaleString("en")} قطعة، كلها مفحوصة ومقاسة`)}</p>
        </div>
        <form action="/shop" role="search" className="w-full sm:w-80">
          <Input key={filters.q ?? ""} name="q" defaultValue={filters.q ?? ""} placeholder={tr("Search brands, items, materials…", "ابحث عن ماركة أو قطعة أو خامة…")} aria-label={t.common.search} />
        </form>
      </div>

      <nav aria-label={tr("Categories", "الفئات")} className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1">
        {CHIPS.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            aria-current={c.active ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors ${c.active ? "border-foreground bg-foreground text-background" : "hover:border-foreground"}`}
          >
            {c.label}
          </Link>
        ))}
      </nav>

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside>
          <details className="rounded-xl border p-4 lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <SlidersHorizontal className="size-4" /> {tr("Filters & sort", "التصفية والترتيب")}
            </summary>
            <div className="mt-4">{filterForm("m-")}</div>
          </details>
          <div className="hidden lg:block">{filterForm("d-")}</div>
        </aside>
        <section>
          {items.length ? (
            <>
              <ProductGrid products={items} />
              {pages > 1 && (
                <nav className="mt-10 flex items-center justify-center gap-2 text-sm" aria-label={tr("Pagination", "الصفحات")}>
                  {filters.page! > 1 && <Link className="rounded-lg border px-3 py-1.5" href={pageHref(filters.page! - 1)}>{tr("Previous", "السابق")}</Link>}
                  <span className="px-2 text-muted-foreground">{fmt(t.common.page, { page: filters.page!, pages })}</span>
                  {filters.page! < pages && <Link className="rounded-lg border px-3 py-1.5" href={pageHref(filters.page! + 1)}>{tr("Next", "التالي")}</Link>}
                </nav>
              )}
            </>
          ) : (
            <EmptyState title={tr("No items match your filters", "لا توجد قطع تطابق التصفية")} description={tr("Try widening your price range or clearing a filter.", "جرّب توسيع نطاق السعر أو إزالة أحد الفلاتر.")} />
          )}
        </section>
      </div>
    </div>
  );
}
