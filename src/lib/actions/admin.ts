"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError, type ActionState } from "@/lib/action-result";
import { getPaymentProvider } from "@/lib/payments";
import { toPiasters } from "@/lib/money";
import type { AppRole } from "@/lib/types";

const ROLES = ["buyer", "seller", "admin", "authenticator", "quality_inspector", "photographer", "warehouse", "delivery", "support", "finance"] as const;

async function audit(action: string, table: string, recordId: string, data: object) {
  const session = await requireRole(["admin", "finance", "support"]);
  await createAdminClient().from("audit_logs").insert({ actor_id: session.userId, action, table_name: table, record_id: recordId, new_data: data });
}

export async function setRole(formData: FormData) {
  const session = await requireRole(["admin"]);
  const userId = z.string().uuid().parse(formData.get("userId"));
  const role = z.enum(ROLES).parse(formData.get("role")) as AppRole;
  const grant = formData.get("grant") === "1";
  if (userId === session.userId && role === "admin" && !grant) throw new Error("You cannot remove your own admin role");
  const supabase = await createClient();
  if (grant) await supabase.from("user_roles").upsert({ user_id: userId, role, granted_by: session.userId });
  else await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role);
  revalidatePath("/admin/users");
}

export async function setUserStatus(formData: FormData) {
  await requireRole(["admin"]);
  const userId = z.string().uuid().parse(formData.get("userId"));
  const status = z.enum(["active", "suspended", "banned"]).parse(formData.get("status"));
  const supabase = await createClient();
  await supabase.from("profiles").update({ status }).eq("id", userId);
  if (status !== "active") await createAdminClient().from("wallets").update({ is_frozen: true }).eq("user_id", userId);
  else await createAdminClient().from("wallets").update({ is_frozen: false }).eq("user_id", userId);
  revalidatePath("/admin/users");
}

export async function reviewKyc(formData: FormData) {
  const session = await requireRole(["admin", "support"]);
  const id = z.string().uuid().parse(formData.get("id"));
  const approve = formData.get("approve") === "1";
  const admin = createAdminClient();
  const { data: kyc } = await admin
    .from("identity_verifications")
    .update({ status: approve ? "verified" : "rejected", reviewed_by: session.userId, reviewed_at: new Date().toISOString(), rejection_reason: approve ? null : String(formData.get("reason") ?? "Documents unclear") })
    .eq("id", id)
    .select("user_id")
    .single();
  if (kyc) {
    await admin.from("profiles").update({ kyc_status: approve ? "verified" : "rejected" }).eq("id", kyc.user_id);
    await admin.rpc("notify", {
      p_user: kyc.user_id, p_type: "kyc", p_title: approve ? "Identity verified" : "Identity verification failed",
      p_body: approve ? "You can now request payouts." : "Please re-upload clear photos of your ID.", p_link: "/seller/payouts", p_data: {},
    });
  }
  revalidatePath("/admin/users");
}

export async function cancelAuction(formData: FormData) {
  await requireRole(["admin"]);
  const id = z.string().uuid().parse(formData.get("auctionId"));
  const reason = String(formData.get("reason") ?? "Cancelled by admin").slice(0, 300);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_auction", { p_auction: id, p_reason: reason });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/auctions");
}

export async function issueRefund(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["finance", "support"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const full = formData.get("full") === "1";
  const amount = full ? 0 : toPiasters(formData.get("amount"));
  const destination = formData.get("destination") === "original_method" ? "original_method" : "wallet";
  const reason = z.string().trim().min(5).max(500).safeParse(formData.get("reason"));
  if (!reason.success) return { ok: false, message: "Give a reason (5+ characters)." };
  if (!full && !amount) return { ok: false, message: "Enter a refund amount." };

  const supabase = await createClient();
  const { data: refundId, error } = await supabase.rpc("issue_refund", {
    p_order: orderId, p_amount: amount ?? 0, p_destination: destination, p_reason: reason.data, p_full: full,
  });
  if (error) return { ok: false, message: friendlyError(error) };

  // Original-method refunds: call the gateway, then settle the refund row.
  const admin = createAdminClient();
  const { data: refund } = await admin.from("refunds").select("id, amount, status, payment:payments(provider, provider_transaction_id)").eq("id", refundId).single();
  const payment = refund?.payment as unknown as { provider: string; provider_transaction_id: string | null } | null;
  if (refund?.status === "processing" && payment?.provider_transaction_id) {
    const result = await getPaymentProvider(payment.provider).refund({ providerTransactionId: payment.provider_transaction_id, amount: refund.amount });
    await admin.rpc("complete_provider_refund", { p_refund: refund.id, p_provider_refund_id: result.providerRefundId ?? null, p_success: result.ok });
  }
  if (formData.get("not_as_described") === "1") {
    const { error: problemError } = await supabase.rpc("record_not_as_described", { p_order: orderId, p_note: reason.data });
    if (problemError) return { ok: false, message: `Refund issued, but the seller problem was not recorded: ${friendlyError(problemError)}` };
  }
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/refunds");
  return { ok: true, message: "Refund issued" };
}

export async function settlePayout(formData: FormData) {
  await requireRole(["finance"]);
  const id = z.string().uuid().parse(formData.get("payoutId"));
  const paid = formData.get("paid") === "1";
  const supabase = await createClient();
  const { error } = await supabase.rpc("settle_payout", {
    p_payout: id, p_paid: paid, p_reference: String(formData.get("reference") ?? "") || null, p_reason: String(formData.get("reason") ?? "") || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/payouts");
}

export async function reviewFraudFlag(formData: FormData) {
  const session = await requireRole(["admin"]);
  const id = z.string().uuid().parse(formData.get("id"));
  const status = z.enum(["reviewing", "confirmed", "dismissed"]).parse(formData.get("status"));
  const supabase = await createClient();
  const { data: flag } = await supabase
    .from("fraud_flags")
    .update({ status, reviewed_by: session.userId, reviewed_at: new Date().toISOString(), resolution: String(formData.get("resolution") ?? "") || null })
    .eq("id", id)
    .select("user_id, severity")
    .single();
  if (status === "confirmed" && flag?.user_id && (flag.severity === "high" || flag.severity === "critical")) {
    await supabase.from("profiles").update({ status: "suspended" }).eq("id", flag.user_id);
    await createAdminClient().from("wallets").update({ is_frozen: true }).eq("user_id", flag.user_id);
  }
  revalidatePath("/admin/fraud");
}

export async function assignTask(formData: FormData) {
  const session = await requireRole(["admin"]);
  const id = z.string().uuid().parse(formData.get("taskId"));
  const assignee = z.string().uuid().or(z.literal("")).parse(formData.get("assignee"));
  const supabase = await createClient();
  await supabase.from("staff_tasks").update({ assigned_to: assignee || null, assigned_by: session.userId, status: "queued" }).eq("id", id);
  revalidatePath("/admin/staff");
}

export async function updateSetting(formData: FormData) {
  const session = await requireRole(["admin"]);
  const key = z.string().regex(/^[a-z_]+$/).parse(formData.get("key"));
  const raw = String(formData.get("value") ?? "").trim();
  const value = /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
  const supabase = await createClient();
  await supabase.from("platform_settings").update({ value, updated_by: session.userId, updated_at: new Date().toISOString() }).eq("key", key);
  await audit("setting_changed", "platform_settings", key, { value });
  revalidatePath("/admin/settings");
}
