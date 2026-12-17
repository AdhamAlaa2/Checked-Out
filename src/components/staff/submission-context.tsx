import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";

/** Loads a product in inspection plus the seller's original submission. */
export async function loadInspection(productId: string) {
  const supabase = await createClient();
  const { data: product } = await supabase
    .from("products")
    .select("*, brand:brands(id, name, tier, requires_expert_auth), category:categories(name, measurement_template), submission:item_submissions(code, seller_description, claimed_brand, size_label, expected_price, seller_photo_paths, purchase_proof_path, travel_proof_path, proof_kind, original_price, purchase_country, storage_location)")
    .eq("id", productId)
    .maybeSingle();
  if (!product) notFound();
  const sub = product.submission as { seller_photo_paths: string[]; purchase_proof_path: string | null; travel_proof_path: string | null } | null;
  const paths = [...(sub?.seller_photo_paths ?? []), ...(sub?.purchase_proof_path ? [sub.purchase_proof_path] : []), ...(sub?.travel_proof_path ? [sub.travel_proof_path] : [])];
  const signed = paths.length ? (await supabase.storage.from("submissions").createSignedUrls(paths, 600)).data ?? [] : [];
  return { product, sellerMedia: signed.map((s) => s.signedUrl).filter(Boolean) as string[] };
}

export function SubmissionSummary({ product, sellerMedia }: Awaited<ReturnType<typeof loadInspection>>) {
  const sub = product.submission as { code: string; seller_description: string | null; claimed_brand: string | null; size_label: string | null; storage_location: string | null } | null;
  const brand = product.brand as { name: string; tier: string; requires_expert_auth: boolean } | null;
  return (
    <aside className="space-y-3 rounded-2xl bg-muted/50 p-5 text-sm">
      <p className="font-mono text-xs">{product.sku} · {sub?.code} · bin {sub?.storage_location ?? "—"}</p>
      <p className="font-semibold">{product.title}</p>
      <p>Brand: {brand?.name ?? sub?.claimed_brand ?? "—"} {brand?.requires_expert_auth && <span className="ms-1 rounded bg-gold/20 px-1.5 text-xs">Expert auth required</span>}</p>
      <p>Category: {(product.category as { name: string } | null)?.name ?? "—"} · Size {sub?.size_label ?? "—"}</p>
      {sub?.seller_description && <p className="text-muted-foreground">&ldquo;{sub.seller_description}&rdquo;</p>}
      {sellerMedia.length > 0 && (
        <div className="grid grid-cols-4 gap-1.5">
          {sellerMedia.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Seller upload" className="aspect-square w-full rounded object-cover" /></a>
          ))}
        </div>
      )}
    </aside>
  );
}
