"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError, type ActionState } from "@/lib/action-result";
import { startPayment } from "@/lib/payments";
import { toPiasters } from "@/lib/money";

/** Get (or create) the caller's pending subscription row for the plan. */
async function pendingSubscription(userId: string, planId: string) {
  const admin = createAdminClient();
  const { data: live } = await admin
    .from("seller_subscriptions")
    .select("id, status")
    .eq("user_id", userId)
    .in("status", ["pending", "active", "past_due"])
    .maybeSingle();
  if (live) return live;
  const { data, error } = await admin.from("seller_subscriptions").insert({ user_id: userId, plan_id: planId }).select("id, status").single();
  if (error) throw new Error(error.message);
  return data;
}

export async function subscribe(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession("/seller/subscription");
  const method = formData.get("method") === "wallet" ? "wallet" : "card";
  const planCode = formData.get("plan") === "seller_premium" ? "seller_premium" : "seller_monthly";
  const supabase = await createClient();
  const { data: plan } = await supabase.from("subscription_plans").select("id, price, name").eq("code", planCode).eq("is_active", true).single();
  if (!plan) return { ok: false, message: "Plan unavailable" };
  const sub = await pendingSubscription(session.userId, plan.id);

  if (method === "wallet") {
    const admin = createAdminClient();
    const { data: payment, error } = await admin
      .from("payments")
      .insert({
        user_id: session.userId, purpose: "subscription", subscription_id: sub.id, amount: plan.price,
        method: "wallet", provider: "wallet", idempotency_key: `sub-wallet:${sub.id}:${plan.id}:${new Date().toISOString().slice(0, 10)}`,
        metadata: { plan_id: plan.id },
      })
      .select("id")
      .single();
    if (error) return { ok: false, message: friendlyError(error) };
    // activate_subscription debits the wallet atomically; CHECK constraints stop overdrafts
    const { error: actError } = await admin.rpc("activate_subscription", { p_payment: payment.id });
    if (actError) {
      await admin.from("payments").update({ status: "failed", failure_reason: actError.message }).eq("id", payment.id);
      return { ok: false, message: friendlyError(actError) };
    }
    revalidatePath("/seller", "layout");
    redirect("/seller/subscription?paid=1");
  }

  const url = await startPayment({
    purpose: "subscription",
    subscriptionId: sub.id,
    userId: session.userId,
    email: session.email ?? "",
    name: session.profile?.full_name ?? "Seller",
    phone: session.profile?.phone,
    amount: plan.price,
    description: `Seller membership — ${plan.name}`,
    returnPath: "/seller/subscription?paid=1",
    metadata: { plan_id: plan.id },
  });
  redirect(url);
}

export async function toggleAutoRenew(formData: FormData) {
  const session = await requireSession();
  const cancel = formData.get("cancel") === "1";
  await createAdminClient()
    .from("seller_subscriptions")
    .update({ cancel_at_period_end: cancel })
    .eq("user_id", session.userId)
    .eq("status", "active");
  revalidatePath("/seller/subscription");
}

const submissionSchema = z.object({
  title: z.string().trim().min(3).max(140),
  category_id: z.string().uuid("Choose a category"),
  brand_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  claimed_brand: z.string().trim().max(60).optional(),
  size_label: z.string().trim().max(20).optional(),
  seller_description: z.string().trim().max(4000).optional(),
  expected_price: z.string().optional(),
  handover_method: z.enum(["dropoff", "pickup"]),
  pickup_address_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  photo_paths: z.string().optional(),
  purchase_proof_path: z.string().optional(),
  travel_proof_path: z.string().optional(),
  proof_kind: z.enum(["receipt_tags", "bought_abroad", "tags_box", "none"]).default("none"),
  original_price: z.string().optional(),
  purchase_country: z.string().trim().max(60).optional(),
});

export async function submitItem(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession("/seller/submit");
  if (!session.hasActiveSubscription) return { ok: false, message: "An active seller membership is required." };
  const parsed = submissionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Please complete the required fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;
  if (!d.brand_id && !d.claimed_brand) return { ok: false, message: "Choose a brand or type it in." };
  if (d.handover_method === "pickup" && !d.pickup_address_id) return { ok: false, message: "Choose a pickup address." };

  // Only accept storage paths inside the caller's own folder.
  const ownPath = (p: string) => p.startsWith(`${session.userId}/`) && !p.includes("..");
  const photos = (d.photo_paths ?? "").split(",").map((s) => s.trim()).filter(ownPath).slice(0, 10);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("item_submissions")
    .insert({
      seller_id: session.userId,
      title: d.title,
      category_id: d.category_id,
      brand_id: d.brand_id ?? null,
      claimed_brand: d.claimed_brand || null,
      size_label: d.size_label || null,
      seller_description: d.seller_description || null,
      expected_price: toPiasters(d.expected_price ?? null),
      handover_method: d.handover_method,
      pickup_address_id: d.pickup_address_id ?? null,
      seller_photo_paths: photos,
      purchase_proof_path: d.purchase_proof_path && ownPath(d.purchase_proof_path) ? d.purchase_proof_path : null,
      travel_proof_path: d.travel_proof_path && ownPath(d.travel_proof_path) ? d.travel_proof_path : null,
      proof_kind: d.proof_kind,
      original_price: toPiasters(d.original_price ?? null),
      purchase_country: d.proof_kind === "bought_abroad" ? d.purchase_country || null : null,
    })
    .select("id")
    .single();
  if (error) {
    const limit = error.message.match(/monthly limit of (\d+) items reached/);
    if (limit) return { ok: false, message: `You've reached your plan's limit of ${limit[1]} items this month. Upgrade to Premium to submit more.` };
    return { ok: false, message: friendlyError(error) };
  }
  revalidatePath("/seller/submissions");
  redirect(`/seller/submissions/${data.id}?new=1`);
}

const decisionSchema = z.object({
  submissionId: z.string().uuid(),
  decision: z.enum(["accept", "reject"]),
  listing_type: z.enum(["fixed", "auction"]).default("fixed"),
  duration: z.coerce.number().refine((n) => [7, 14, 21, 28].includes(n)).optional(),
  start_price: z.string().optional(),
  reserve_price: z.string().optional(),
  price: z.string().optional(),
});

export async function decideAssessment(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = decisionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Choose how you want to list the item." };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("seller_decide", {
    p_submission: d.submissionId,
    p_accept: d.decision === "accept",
    p_listing_type: d.listing_type,
    p_duration_days: d.listing_type === "auction" ? (d.duration ?? 7) : null,
    p_start_price: d.listing_type === "auction" ? toPiasters(d.start_price ?? null) : null,
    p_reserve_price: d.listing_type === "auction" ? toPiasters(d.reserve_price ?? null) : null,
    p_price: d.listing_type === "fixed" ? toPiasters(d.price ?? null) : null,
  });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath(`/seller/submissions/${d.submissionId}`);
  return { ok: true, message: d.decision === "accept" ? "Approved — your item is going to the photo studio." : "We'll arrange the return of your item." };
}

const payoutSchema = z.object({
  amount: z.string(),
  method: z.enum(["bank_transfer", "instapay", "mobile_wallet"]),
  destination: z.string().trim().min(5).max(64),
});

export async function requestPayout(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = payoutSchema.safeParse(Object.fromEntries(formData));
  const amount = toPiasters(parsed.success ? parsed.data.amount : null);
  if (!parsed.success || !amount) return { ok: false, message: "Enter an amount and payout destination." };
  const dest = parsed.data.destination;
  // Store only a masked value; full details go to the payout provider's vault in production.
  const masked = dest.length > 6 ? `${dest.slice(0, 2)}${"•".repeat(Math.max(0, dest.length - 6))}${dest.slice(-4)}` : dest;
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_payout", {
    p_amount: amount, p_method: parsed.data.method, p_destination_masked: masked, p_destination_ref: null,
  });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/seller/payouts");
  return { ok: true, message: "Payout requested — usually paid within 2 business days." };
}

export async function submitKyc(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const front = String(formData.get("front_path") ?? "");
  const back = String(formData.get("back_path") ?? "");
  const selfie = String(formData.get("selfie_path") ?? "");
  const own = (p: string) => p.startsWith(`${session.userId}/`) && !p.includes("..");
  if (!own(front) || (back && !own(back)) || (selfie && !own(selfie))) return { ok: false, message: "Upload your ID photos first." };
  const supabase = await createClient();
  const { error } = await supabase.from("identity_verifications").insert({
    user_id: session.userId, document_type: "national_id", front_path: front, back_path: back || null, selfie_path: selfie || null,
  });
  if (error) return { ok: false, message: friendlyError(error) };
  await createAdminClient().from("profiles").update({ kyc_status: "pending" }).eq("id", session.userId);
  revalidatePath("/seller/payouts");
  return { ok: true, message: "Thanks! We'll verify your identity within 24 hours." };
}
