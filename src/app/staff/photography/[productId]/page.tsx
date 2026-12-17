import Image from "next/image";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deleteProductImage } from "@/lib/actions/staff";
import { PageHeader } from "@/components/layout/page-header";
import { loadInspection, SubmissionSummary } from "@/components/staff/submission-context";
import { PhotoTools } from "./photo-tools";

export default async function PhotographyPage({ params }: PageProps<"/staff/photography/[productId]">) {
  const session = await requireRole(["photographer"]);
  const { productId } = await params;
  const ctx = await loadInspection(productId);
  const supabase = await createClient();
  const [{ data: images }, { data: defects }, { data: product }] = await Promise.all([
    supabase.from("product_images").select("id, url, sort_order").eq("product_id", productId).order("sort_order"),
    supabase.from("product_defects").select("id, location, description").eq("product_id", productId),
    supabase.from("products").select("seller_id").eq("id", productId).single(),
  ]);
  const { data: premium } = product ? await supabase.rpc("is_premium_seller", { p_user: product.seller_id }) : { data: false };
  const minPhotos = premium ? 6 : 3;
  return (
    <>
      <PageHeader
        title="Photography"
        description={premium
          ? "Premium seller: at least 6 photos, including detail close-ups (label, hardware, texture). The item goes on sale when you finish."
          : "The seller has approved the price. The item goes on sale when you finish."}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {(images ?? []).map((img, i) => (
              <div key={img.id} className="group relative aspect-[4/5] overflow-hidden rounded-lg bg-muted">
                <Image src={img.url} alt="" fill sizes="200px" className="object-cover" />
                {i === 0 && <span className="absolute start-1 top-1 rounded bg-background/90 px-1.5 text-[10px] font-semibold">COVER</span>}
                <form action={deleteProductImage} className="absolute end-1 top-1 opacity-0 group-hover:opacity-100">
                  <input type="hidden" name="imageId" value={img.id} />
                  <input type="hidden" name="productId" value={productId} />
                  <button className="rounded bg-background/90 px-1.5 text-[10px]">Remove</button>
                </form>
              </div>
            ))}
          </div>
          <PhotoTools productId={productId} userId={session.userId} count={images?.length ?? 0} minPhotos={minPhotos} />
          {!!defects?.length && (
            <div className="rounded-2xl border p-4 text-sm">
              <p className="font-medium">Flaws to photograph</p>
              <ul className="mt-2 list-disc ps-5 text-muted-foreground">{defects.map((d) => <li key={d.id}>{d.location}: {d.description}</li>)}</ul>
            </div>
          )}
        </div>
        <SubmissionSummary {...ctx} />
      </div>
    </>
  );
}
