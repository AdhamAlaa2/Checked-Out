"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionState } from "@/lib/action-result";
import { toPiasters } from "@/lib/money";

// Every action re-checks the role server-side; the SQL functions check again.

export async function receiveSubmission(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["warehouse"]);
  const code = z.string().trim().min(4).safeParse(formData.get("code"));
  const location = String(formData.get("location") ?? "").trim() || null;
  if (!code.success) return { ok: false, message: "Enter the submission reference." };
  const supabase = await createClient();
  const { data: sub } = await supabase.from("item_submissions").select("id").eq("code", code.data.toUpperCase()).maybeSingle();
  if (!sub) return { ok: false, message: "No submission with that reference." };
  const { error } = await supabase.rpc("receive_submission", { p_submission: sub.id, p_location_code: location });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/staff/intake");
  return { ok: true, message: `${code.data} received and queued for authentication.` };
}

const authSchema = z.object({
  productId: z.string().uuid(),
  result: z.enum(["authentic", "counterfeit", "inconclusive"]),
  brand_verified: z.coerce.boolean().default(false),
  confidence: z.coerce.number().int().min(0).max(100),
  methods: z.array(z.string()).default([]),
  serial: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(2000).optional(),
  brand_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  proof_level: z.enum(["receipt_tags", "bought_abroad", "tags_box", "none"]).default("none"),
  original_price: z.string().optional(),
  purchase_country: z.string().trim().max(60).optional(),
});

export async function recordAuthentication(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["authenticator"]);
  const parsed = authSchema.safeParse({ ...Object.fromEntries(formData), methods: formData.getAll("methods") });
  if (!parsed.success) return { ok: false, message: "Complete the verdict, confidence and methods." };
  const d = parsed.data;
  const supabase = await createClient();
  // One call: the proof label and the verdict are saved together or not at all.
  const { error } = await supabase.rpc("record_proof_check", {
    p_product: d.productId, p_level: d.proof_level,
    p_original_price: toPiasters(d.original_price ?? null), p_country: d.purchase_country ?? null,
    p_result: d.result, p_brand_verified: d.brand_verified, p_confidence: d.confidence,
    p_methods: d.methods, p_serial: d.serial || null, p_notes: d.notes || null, p_brand: d.brand_id ?? null,
  });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/staff/authentication");
  redirect("/staff/authentication?done=1");
}

export async function recordQuality(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["quality_inspector"]);
  const productId = z.string().uuid().parse(formData.get("productId"));
  const score = Number(formData.get("score"));
  const price = toPiasters(formData.get("recommended_price"));
  if (!(score >= 0 && score <= 5) || !price) return { ok: false, message: "Score (0–5) and recommended price are required." };

  const measurements: Record<string, number> = {};
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("m_") && String(v).trim()) {
      const mm = Math.round(Number(v));
      if (!Number.isFinite(mm) || mm <= 0) return { ok: false, message: `Invalid measurement for ${k.slice(2)}` };
      measurements[k.slice(2)] = mm;
    }
  }
  const defects: { location: string; description: string; severity: string }[] = [];
  const locs = formData.getAll("d_location"), descs = formData.getAll("d_description"), sevs = formData.getAll("d_severity");
  locs.forEach((l, i) => {
    if (String(l).trim() && String(descs[i] ?? "").trim()) defects.push({ location: String(l), description: String(descs[i]), severity: String(sevs[i] ?? "minor") });
  });

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_quality", {
    p_product: productId,
    p_score: Math.round(score * 2) / 2,
    p_grade: String(formData.get("grade")),
    p_summary: String(formData.get("summary") ?? ""),
    p_material: String(formData.get("material") ?? "") || null,
    p_fit: String(formData.get("fit") ?? "not_applicable"),
    p_color: String(formData.get("color") ?? "") || null,
    p_size_label: String(formData.get("size_label") ?? "") || null,
    p_recommended_price: price,
    p_rationale: String(formData.get("rationale") ?? "") || null,
    p_measurements: measurements,
    p_defects: defects,
    p_description: String(formData.get("description") ?? "") || null,
    p_gender: String(formData.get("gender") ?? "") || null,
  });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/staff/quality");
  redirect("/staff/quality?done=1");
}

export async function addProductImage(productId: string, path: string, url: string) {
  const session = await requireRole(["photographer"]);
  z.string().uuid().parse(productId);
  if (!path.startsWith(`${session.userId}/`)) throw new Error("invalid path");
  const supabase = await createClient();
  const { count } = await supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", productId);
  await supabase.from("product_images").insert({ product_id: productId, storage_path: path, url, sort_order: count ?? 0, uploaded_by: session.userId });
  revalidatePath(`/staff/photography/${productId}`);
}

export async function deleteProductImage(formData: FormData) {
  await requireRole(["photographer"]);
  const id = z.string().uuid().parse(formData.get("imageId"));
  const productId = z.string().uuid().parse(formData.get("productId"));
  const supabase = await createClient();
  await supabase.from("product_images").delete().eq("id", id);
  revalidatePath(`/staff/photography/${productId}`);
}

export async function completePhotography(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["photographer"]);
  const productId = z.string().uuid().parse(formData.get("productId"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_photography", { p_product: productId });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/staff/photography");
  redirect("/staff/photography?done=1");
}

export async function markPacked(formData: FormData) {
  await requireRole(["warehouse"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const supabase = await createClient();
  await supabase.rpc("mark_packed", { p_order: orderId });
  revalidatePath("/staff/warehouse");
}

export async function dispatchShipment(formData: FormData) {
  await requireRole(["delivery", "warehouse"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const supabase = await createClient();
  // The OTP is returned once and sent to the buyer (in-app notification; SMS in production).
  await supabase.rpc("dispatch_shipment", { p_order: orderId, p_courier: null });
  revalidatePath("/staff/delivery");
}

export async function confirmDelivery(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["delivery"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const otp = z.string().regex(/^\d{4}$/).safeParse(formData.get("otp"));
  if (!otp.success) return { ok: false, message: "Enter the 4-digit code from the customer." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_delivery", {
    p_order: orderId, p_otp: otp.data, p_proof_path: null, p_cash_collected: formData.get("cash") === "1",
  });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/staff/delivery");
  // The card disappears on success, so confirm via a banner rather than a toast.
  redirect("/staff/delivery?delivered=1");
}

export async function reportDeliveryFailure(formData: FormData) {
  await requireRole(["delivery"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const reason = String(formData.get("reason") ?? "Customer unavailable").slice(0, 200);
  const supabase = await createClient();
  await supabase.rpc("report_delivery_failure", { p_order: orderId, p_reason: reason });
  revalidatePath("/staff/delivery");
}

/** Cash order: the customer refused to pay at the door. The items go back on sale. */
export async function reportCodRefused(formData: FormData) {
  await requireRole(["delivery"]);
  const orderId = z.string().uuid().parse(formData.get("orderId"));
  const reason = String(formData.get("reason") ?? "").slice(0, 200);
  const supabase = await createClient();
  await supabase.rpc("report_cod_refused", { p_order: orderId, p_reason: reason || null });
  revalidatePath("/staff/delivery");
}

export async function claimNextTask(formData: FormData) {
  const type = z.enum(["intake", "authentication", "quality", "photography", "packing", "delivery", "support"]).parse(formData.get("type"));
  await requireRole(type === "authentication" ? ["authenticator"] : type === "quality" ? ["quality_inspector"] : type === "photography" ? ["photographer"] : type === "delivery" ? ["delivery"] : type === "support" ? ["support"] : ["warehouse"]);
  const supabase = await createClient();
  const { data } = await supabase.rpc("claim_next_task", { p_type: type });
  const task = data as { product_id: string | null } | null;
  const base = type === "authentication" ? "/staff/authentication" : type === "quality" ? "/staff/quality" : type === "photography" ? "/staff/photography" : `/staff/${type}`;
  redirect(task?.product_id ? `${base}/${task.product_id}` : `${base}?empty=1`);
}

export async function updateTicket(formData: FormData) {
  const session = await requireRole(["support"]);
  const id = z.string().uuid().parse(formData.get("ticketId"));
  const status = z.enum(["open", "pending_customer", "pending_internal", "resolved", "closed"]).parse(formData.get("status"));
  const supabase = await createClient();
  await supabase
    .from("support_tickets")
    .update({ status, assigned_to: session.userId, resolved_at: status === "resolved" ? new Date().toISOString() : null })
    .eq("id", id);
  revalidatePath(`/staff/support/${id}`);
  revalidatePath("/staff/support");
}
