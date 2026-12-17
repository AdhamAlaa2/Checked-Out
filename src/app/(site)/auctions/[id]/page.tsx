import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Stable deep-link for notifications: /auctions/:id -> product page. */
export default async function AuctionRedirect({ params }: PageProps<"/auctions/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("auctions").select("product:products(slug)").eq("id", id).maybeSingle();
  const slug = (data?.product as unknown as { slug: string } | null)?.slug;
  if (!slug) notFound();
  redirect(`/products/${slug}`);
}
