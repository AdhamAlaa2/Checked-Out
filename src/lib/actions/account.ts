"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, isLocale } from "@/i18n/config";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/action-result";
import { startPayment } from "@/lib/payments";
import { toPiasters } from "@/lib/money";

const egPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .transform((v) => (v.startsWith("01") ? `+2${v}` : v))
  .pipe(z.string().regex(/^\+201[0125][0-9]{8}$/, "Enter an Egyptian mobile number"));

const addressSchema = z.object({
  label: z.string().trim().min(1).max(30).default("Home"),
  recipient_name: z.string().trim().min(2).max(80),
  phone: egPhone,
  zone_id: z.string().uuid("Choose a delivery area"),
  district: z.string().trim().min(2).max(80),
  street: z.string().trim().min(2).max(160),
  building: z.string().trim().max(40).optional(),
  floor: z.string().trim().max(10).optional(),
  apartment: z.string().trim().max(10).optional(),
  landmark: z.string().trim().max(160).optional(),
  is_default: z.coerce.boolean().optional(),
});

export async function addAddress(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const parsed = addressSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Please complete the address.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { count } = await supabase.from("shipping_addresses").select("id", { count: "exact", head: true }).eq("user_id", session.userId);
  const makeDefault = parsed.data.is_default || !count;
  if (makeDefault) await supabase.from("shipping_addresses").update({ is_default: false }).eq("user_id", session.userId);
  const { error } = await supabase.from("shipping_addresses").insert({ ...parsed.data, is_default: makeDefault, user_id: session.userId });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/account/addresses");
  revalidatePath("/checkout");
  return { ok: true, message: "Address saved" };
}

export async function setDefaultAddress(formData: FormData) {
  const session = await requireSession();
  const id = z.string().uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("shipping_addresses").update({ is_default: false }).eq("user_id", session.userId);
  await supabase.from("shipping_addresses").update({ is_default: true }).eq("id", id).eq("user_id", session.userId);
  revalidatePath("/account/addresses");
}

export async function deleteAddress(formData: FormData) {
  const session = await requireSession();
  const id = z.string().uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("shipping_addresses").delete().eq("id", id).eq("user_id", session.userId);
  revalidatePath("/account/addresses");
}

const profileSchema = z.object({
  full_name: z.string().trim().min(2).max(80),
  display_name: z.string().trim().max(40).optional(),
  city: z.string().trim().max(60).optional(),
  bio: z.string().trim().max(300).optional(),
  preferred_locale: z.enum(["en", "ar"]).default("en"),
});

export async function updateProfile(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Please check your details.", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", session.userId);
  if (error) return { ok: false, message: friendlyError(error) };
  const locale = parsed.data.preferred_locale;
  if (isLocale(locale)) {
    (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    revalidatePath("/", "layout");
  } else {
    revalidatePath("/account/profile");
  }
  return { ok: true, message: "Profile updated" };
}

export async function markAllNotificationsRead() {
  const session = await requireSession();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", session.userId).is("read_at", null);
  revalidatePath("/account/notifications");
}

export async function topUpWallet(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const amount = toPiasters(formData.get("amount"));
  if (!amount || amount < 10000 || amount > 20000000) return { ok: false, message: "Top-ups must be between 100 and 200,000 EGP." };
  const url = await startPayment({
    purpose: "wallet_topup",
    userId: session.userId,
    email: session.email ?? "",
    name: session.profile?.full_name ?? "Customer",
    phone: session.profile?.phone,
    amount,
    description: "Checked Out wallet top-up",
    returnPath: "/account/wallet?topup=1",
  });
  redirect(url);
}

const ticketSchema = z.object({
  category: z.enum(["order", "delivery", "payment", "refund", "authentication", "auction", "account", "seller", "other"]),
  subject: z.string().trim().min(3).max(160),
  body: z.string().trim().min(10).max(5000),
  order_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
});

export async function createTicket(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const parsed = ticketSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Please describe your issue (10+ characters).", fieldErrors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const priority = parsed.data.category === "payment" || parsed.data.category === "refund" ? "high" : "normal";
  const { data: ticket, error } = await supabase
    .from("support_tickets")
    .insert({ user_id: session.userId, category: parsed.data.category, subject: parsed.data.subject, order_id: parsed.data.order_id ?? null, priority })
    .select("id")
    .single();
  if (error) return { ok: false, message: friendlyError(error) };
  await supabase.from("ticket_messages").insert({ ticket_id: ticket.id, author_id: session.userId, body: parsed.data.body });
  revalidatePath("/account/support");
  redirect(`/account/support/${ticket.id}`);
}

export async function replyTicket(_: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const ticketId = z.string().uuid().parse(formData.get("ticketId"));
  const body = z.string().trim().min(1).max(5000).safeParse(formData.get("body"));
  if (!body.success) return { ok: false, message: "Write a message first." };
  const supabase = await createClient();
  const isInternal = formData.get("internal") === "on";
  const { error } = await supabase.from("ticket_messages").insert({ ticket_id: ticketId, author_id: session.userId, body: body.data, is_internal: isInternal });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath(`/account/support/${ticketId}`);
  revalidatePath(`/staff/support/${ticketId}`);
  return { ok: true, message: "Sent" };
}

// ---------------------------------------------------------------------------
// Mobile verification (Supabase Auth SMS OTP → sync_verified_phone)
// ---------------------------------------------------------------------------
function smsError(error: { message?: string; code?: string }): string {
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  if (code === "phone_provider_disabled" || msg.includes("provider") || msg.includes("sms")) {
    return "We can't send SMS codes yet — mobile verification is being set up. Please try again later.";
  }
  if (code === "over_sms_send_rate_limit" || msg.includes("rate limit") || msg.includes("seconds")) {
    return "Please wait a moment before requesting another code.";
  }
  if (code === "phone_exists" || msg.includes("already")) return "This mobile number is already linked to another account.";
  if (code === "otp_expired" || msg.includes("expired") || msg.includes("invalid")) return "That code is wrong or has expired. Request a new one.";
  return error.message || "Something went wrong. Please try again.";
}

export async function sendPhoneCode(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const phone = egPhone.safeParse(formData.get("phone"));
  if (!phone.success) return { ok: false, message: "Enter an Egyptian mobile number, e.g. 010 1234 5678." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.updateUser({ phone: phone.data });
  if (error) return { ok: false, message: smsError(error), data: { phone: phone.data } };
  // If the auth server is configured without phone confirmation, the number is applied immediately.
  if (data.user?.phone_confirmed_at && data.user.phone === phone.data.replace(/^\+/, "")) {
    const { error: syncError } = await supabase.rpc("sync_verified_phone");
    if (syncError) return { ok: false, message: friendlyError(syncError), data: { phone: phone.data } };
    revalidatePath("/", "layout");
    return { ok: true, message: "Your mobile number is verified.", data: { phone: phone.data, step: "done" } };
  }
  return { ok: true, message: `We sent a 6-digit code to ${phone.data}.`, data: { phone: phone.data, step: "code" } };
}

export async function verifyPhoneCode(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const phone = egPhone.safeParse(formData.get("phone"));
  const code = z.string().trim().regex(/^\d{6}$/).safeParse(formData.get("code"));
  if (!phone.success) return { ok: false, message: "Enter your mobile number again." };
  if (!code.success) return { ok: false, message: "Enter the 6-digit code from the SMS.", data: { phone: phone.data, step: "code" } };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ phone: phone.data, token: code.data, type: "phone_change" });
  if (error) return { ok: false, message: smsError(error), data: { phone: phone.data, step: "code" } };
  const { error: syncError } = await supabase.rpc("sync_verified_phone");
  if (syncError) return { ok: false, message: friendlyError(syncError), data: { phone: phone.data, step: "code" } };
  revalidatePath("/", "layout");
  return { ok: true, message: "Your mobile number is verified.", data: { phone: phone.data, step: "done" } };
}
