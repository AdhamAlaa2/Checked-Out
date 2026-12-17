import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/public-env";
import type { Brand, Category, Product, ProductCardData } from "@/lib/types";

export const CARD_COLUMNS =
  "id, slug, sku, title, price, listing_type, status, quality_score, condition_grade, size_label, primary_image_url, proof_level, original_price, brand:brands(name, slug, tier)";

export interface ProductFilters {
  q?: string;
  category?: string;      // category slug (parent or child)
  brand?: string;         // brand slug
  tier?: string;          // mainstream | premium | luxury
  size?: string;
  condition?: string;
  minQuality?: number;
  minPrice?: number;      // piasters
  maxPrice?: number;
  type?: "fixed" | "auction";
  proof?: "abroad";       // only items bought abroad
  gifts?: boolean;        // only gift-ready items
  sort?: "newest" | "price_asc" | "price_desc" | "quality";
  page?: number;
}

export const PAGE_SIZE = 24;

/** "nike oversized te" -> "nike:* & oversized:* & te:*" (prefix match, injection-safe). */
function toPrefixQuery(q?: string): string | null {
  if (!q) return null;
  const words = q
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((w) => w.length > 1)
    .slice(0, 6);
  return words.length ? words.map((w) => `${w}:*`).join(" & ") : null;
}

export async function listProducts(f: ProductFilters): Promise<{ items: ProductCardData[]; total: number }> {
  if (!isSupabaseConfigured) return { items: [], total: 0 };
  const supabase = await createClient();
  const brandJoin = f.brand || f.tier ? "brand:brands!inner(name, slug, tier)" : "brand:brands(name, slug, tier)";
  let query = supabase
    .from("products")
    .select(CARD_COLUMNS.replace("brand:brands(name, slug, tier)", brandJoin), { count: "exact" })
    .in("status", ["listed", "in_auction"]);

  const tsquery = toPrefixQuery(f.q);
  if (tsquery) query = query.textSearch("search_vector", tsquery, { config: "simple" });
  if (f.brand) query = query.eq("brand.slug", f.brand);
  if (f.tier) query = query.eq("brand.tier", f.tier);
  if (f.size) query = query.ilike("size_label", f.size);
  if (f.condition) query = query.eq("condition_grade", f.condition);
  if (f.minQuality) query = query.gte("quality_score", f.minQuality);
  if (f.minPrice) query = query.gte("price", f.minPrice);
  if (f.maxPrice) query = query.lte("price", f.maxPrice);
  if (f.type) query = query.eq("listing_type", f.type);
  if (f.proof === "abroad") query = query.eq("proof_level", "bought_abroad");
  if (f.gifts) query = query.in("condition_grade", ["new_with_tags", "like_new"]).neq("proof_level", "none");

  if (f.category) {
    const { data: cats } = await supabase.from("categories").select("id, parent_id, slug");
    const root = cats?.find((c) => c.slug === f.category);
    if (root) {
      const ids = [root.id, ...(cats ?? []).filter((c) => c.parent_id === root.id).map((c) => c.id)];
      query = query.in("category_id", ids);
    }
  }

  switch (f.sort) {
    case "price_asc": query = query.order("price", { ascending: true }); break;
    case "price_desc": query = query.order("price", { ascending: false }); break;
    case "quality": query = query.order("quality_score", { ascending: false, nullsFirst: false }); break;
    default: query = query.order("listed_at", { ascending: false, nullsFirst: false });
  }
  const page = Math.max(1, f.page ?? 1);
  query = query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const { data, count, error } = await query;
  if (error) {
    console.error("[listProducts]", error.message);
    return { items: [], total: 0 };
  }
  return { items: (data ?? []) as unknown as ProductCardData[], total: count ?? 0 };
}

export async function getProductBySlug(slug: string) {
  const supabase = await createClient();
  const { data: product, error } = await supabase
    .from("products")
    .select("*, brand:brands(name, slug, tier), category:categories(name, name_ar, slug)")
    .eq("slug", slug)
    .maybeSingle();
  // A failed lookup is not "no such item": show the error screen, not a 404.
  if (error) throw new Error(`Product lookup failed: ${error.message}`);
  if (!product) return null;

  const [images, measurements, auth, quality, defects, events, seller, auction, premium] = await Promise.all([
    supabase.from("product_images").select("id, url, alt_text, kind, sort_order").eq("product_id", product.id).eq("is_public", true).order("sort_order"),
    supabase.from("product_measurements").select("name, value_mm").eq("product_id", product.id),
    supabase.from("authentication_reports").select("result, brand_verified, confidence, methods, created_at").eq("product_id", product.id).eq("is_current", true).maybeSingle(),
    supabase.from("quality_reports").select("quality_score, condition_grade, condition_summary, created_at").eq("product_id", product.id).eq("is_current", true).maybeSingle(),
    supabase.from("product_defects").select("id, location, description, severity").eq("product_id", product.id),
    supabase.from("product_events").select("event_type, created_at, data").eq("product_id", product.id).eq("is_public", true).order("created_at"),
    supabase.from("public_seller_profiles").select("*").eq("id", product.seller_id).maybeSingle(),
    supabase.from("auctions").select("*").eq("product_id", product.id).in("status", ["live", "scheduled", "settled", "ended"]).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.rpc("is_premium_seller", { p_user: product.seller_id }),
  ]);

  return {
    product: product as unknown as Product,
    images: images.data ?? [],
    measurements: measurements.data ?? [],
    authReport: auth.data,
    qualityReport: quality.data,
    defects: defects.data ?? [],
    events: events.data ?? [],
    seller: seller.data as null | { id: string; name: string; avatar_url: string | null; city: string | null; seller_rating: number | null; seller_sales_count: number; seller_problem_count: number; is_verified: boolean; member_since: string },
    auction: auction.data,
    premiumSeller: Boolean(premium.data),
  };
}

export async function getTaxonomy(): Promise<{ brands: Brand[]; categories: Category[] }> {
  if (!isSupabaseConfigured) return { brands: [], categories: [] };
  const supabase = await createClient();
  const [b, c] = await Promise.all([
    supabase.from("brands").select("id, name, slug, tier").eq("is_active", true).order("name"),
    supabase.from("categories").select("id, parent_id, name, name_ar, slug, measurement_template").eq("is_active", true).order("sort_order"),
  ]);
  return { brands: (b.data ?? []) as Brand[], categories: (c.data ?? []) as Category[] };
}

export async function getDeliveryZones() {
  const supabase = await createClient();
  const { data } = await supabase.from("delivery_zones").select("id, code, name, name_ar, fee, eta_hours_min, eta_hours_max").eq("is_active", true).order("sort_order");
  return data ?? [];
}

export async function getSettingNumber(key: string, fallback: number) {
  const supabase = await createClient();
  const { data } = await supabase.from("platform_settings").select("value").eq("key", key).maybeSingle();
  const n = Number(data?.value);
  return Number.isFinite(n) ? n : fallback;
}

/** A live auction with what the vertical auction card shows. */
export interface LiveAuction {
  id: string;
  current_price: number;
  bid_count: number;
  ends_at: string;
  product: { slug: string; title: string; primary_image_url: string | null; quality_score: number | null; size_label: string | null; brand: { name: string } | null } | null;
}

/** Live auctions, soonest-ending first (or newest first). */
export async function listLiveAuctions({ limit = 60, newest = false }: { limit?: number; newest?: boolean } = {}): Promise<LiveAuction[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("auctions")
    .select("id, current_price, bid_count, ends_at, product:products(slug, title, primary_image_url, quality_score, size_label, brand:brands(name))")
    .eq("status", "live")
    .order(newest ? "starts_at" : "ends_at", { ascending: !newest })
    .limit(limit);
  return (data ?? []) as unknown as LiveAuction[];
}
