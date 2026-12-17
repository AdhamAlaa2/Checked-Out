"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/action-result";
import { startPayment } from "@/lib/payments";

const schema = z.object({
  addressId: z.string().uuid("Choose a delivery address"),
  method: z.enum(["wallet", "card", "cod"], { message: "Choose how you want to pay." }),
  note: z.string().trim().max(500).optional(),
  gift_wrap: z.literal("on").optional(),
  gift_receipt: z.literal("on").optional(),
  gift_note: z.string().trim().max(300, "Keep the gift note under 300 characters.").optional(),
});

/**
 * 1. create_checkout_order() locks & reserves items for 15 minutes and computes
 *    every amount server-side (subtotal, 5% fee, zone delivery fee).
 * 2. Wallet: pay_order_with_wallet() books the ledger atomically.
 *    Card: create a payment + hosted checkout; the webhook confirms it.
 */
export async function placeOrder(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession("/checkout");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check your details" };

  const supabase = await createClient();
  // A new attempt replaces any unpaid order from an earlier attempt (its items go back on sale first).
  await supabase.rpc("release_my_pending_orders");
  // Only items still for sale: sold or reserved pieces left in the bag must not block the order.
  const { data: cart } = await supabase
    .from("cart_items")
    .select("product_id, product:products!inner(status)")
    .eq("user_id", session.userId)
    .eq("product.status", "listed");
  const productIds = (cart ?? []).map((c) => c.product_id);
  if (!productIds.length) return { ok: false, message: "Your bag is empty." };

  const { data: orderId, error } = await supabase.rpc("create_checkout_order", {
    p_product_ids: productIds,
    p_address: parsed.data.addressId,
    p_note: parsed.data.note ?? null,
  });
  if (error) return { ok: false, message: friendlyError(error) };

  const g = parsed.data;
  if (g.gift_wrap || g.gift_receipt || g.gift_note) {
    const { error: giftError } = await supabase.rpc("set_order_gift", {
      p_order: orderId, p_wrap: !!g.gift_wrap, p_receipt: !!g.gift_receipt, p_note: g.gift_note ?? null,
    });
    if (giftError) return { ok: false, message: friendlyError(giftError) };
  }

  if (parsed.data.method === "cod") {
    const { error: codError } = await supabase.rpc("place_cod_order", { p_order: orderId });
    if (codError) {
      return { ok: false, message: `${friendlyError(codError)} — your items are reserved for 15 minutes; you can pay by card instead.` };
    }
    revalidatePath("/", "layout");
    redirect(`/account/orders/${orderId}?placed=1`);
  }

  if (parsed.data.method === "wallet") {
    const { error: payError } = await supabase.rpc("pay_order_with_wallet", { p_order: orderId });
    if (payError) {
      return { ok: false, message: `${friendlyError(payError)} — your items are reserved for 15 minutes; you can pay by card instead.` };
    }
    revalidatePath("/", "layout");
    redirect(`/account/orders/${orderId}?placed=1`);
  }

  const { data: order } = await supabase.from("orders").select("id, code, total").eq("id", orderId).single();
  const url = await startPayment({
    purpose: "order",
    orderId: order!.id,
    userId: session.userId,
    email: session.email ?? "",
    name: session.profile?.full_name ?? "Customer",
    phone: session.profile?.phone,
    amount: order!.total,
    description: `Order ${order!.code}`,
    returnPath: `/account/orders/${order!.id}?placed=1`,
  });
  redirect(url);
}

/** Retry card payment for a pending order (e.g. after a declined card). */
export async function retryOrderPayment(formData: FormData) {
  const session = await requireSession();
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const supabase = await createClient();
  const { data: order } = await supabase.from("orders").select("id, code, total, status, payment_due_at").eq("id", orderId).eq("buyer_id", session.userId).single();
  if (!order || order.status !== "pending_payment" || new Date(order.payment_due_at) < new Date()) redirect(`/account/orders/${orderId}`);
  const url = await startPayment({
    purpose: "order", orderId: order.id, userId: session.userId, email: session.email ?? "",
    name: session.profile?.full_name ?? "Customer", phone: session.profile?.phone, amount: order.total,
    description: `Order ${order.code}`, returnPath: `/account/orders/${order.id}?placed=1`,
  });
  redirect(url);
}

/** Buyer cancels a cash-on-delivery order before it leaves the studio. */
export async function cancelCodOrder(formData: FormData) {
  await requireSession();
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const supabase = await createClient();
  await supabase.rpc("cancel_my_cod_order", { p_order: orderId });
  revalidatePath(`/account/orders/${orderId}`);
}
