"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/action-result";
import { toPiasters } from "@/lib/money";

const uuid = z.string().uuid();

export async function addToCart(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const productId = uuid.safeParse(formData.get("productId"));
  if (!session) redirect(`/login?next=${encodeURIComponent(String(formData.get("returnTo") ?? "/shop"))}`);
  if (!productId.success) return { ok: false, message: "Invalid item" };
  const supabase = await createClient();
  const { error } = await supabase.from("cart_items").upsert({ user_id: session.userId, product_id: productId.data });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/cart");
  if (formData.get("buyNow")) redirect("/checkout");
  return { ok: true, message: "Added to bag" };
}

export async function removeFromCart(formData: FormData) {
  const session = await getSession();
  const productId = uuid.safeParse(formData.get("productId"));
  if (!session || !productId.success) return;
  const supabase = await createClient();
  await supabase.from("cart_items").delete().eq("user_id", session.userId).eq("product_id", productId.data);
  revalidatePath("/cart");
}

export async function toggleWishlist(formData: FormData) {
  const session = await getSession();
  const productId = uuid.safeParse(formData.get("productId"));
  if (!session) redirect("/login");
  if (!productId.success) return;
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("wishlists").select("product_id").eq("user_id", session.userId).eq("product_id", productId.data).maybeSingle();
  if (existing) await supabase.from("wishlists").delete().eq("user_id", session.userId).eq("product_id", productId.data);
  else await supabase.from("wishlists").insert({ user_id: session.userId, product_id: productId.data });
  revalidatePath("/account/wishlist");
  revalidatePath(String(formData.get("returnTo") ?? "/"));
}

export async function placeBid(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sign in to bid." };
  const auctionId = uuid.safeParse(formData.get("auctionId"));
  const amount = toPiasters(formData.get("amount"));
  if (!auctionId.success || !amount) return { ok: false, message: "Enter a valid bid amount." };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
  const deviceId = (await cookies()).get("co_did")?.value ?? null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("place_bid", {
    p_auction: auctionId.data,
    p_max_amount: amount,
    p_device_id: deviceId,
    p_ip: ip,
  });
  if (error) return { ok: false, message: friendlyError(error) };
  const result = (data as { result: string }).result;
  revalidatePath(String(formData.get("returnTo") ?? "/auctions"));
  if (result === "outbid") return { ok: false, message: "Another bidder's maximum is higher. Try a higher amount." };
  if (result === "max_raised") return { ok: true, message: "Your maximum bid was raised." };
  return { ok: true, message: "You're the highest bidder!" };
}
