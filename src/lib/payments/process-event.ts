import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { VerifiedEvent } from "./types";

/**
 * Applies a verified gateway event exactly once:
 *  1. insert into payment_webhook_events (UNIQUE provider+event_id) — replays stop here
 *  2. amount check against our payments row (never trust the gateway blindly)
 *  3. dispatch to the SQL function for the payment purpose (all ledger work is in SQL)
 */
export async function processPaymentEvent(provider: string, event: VerifiedEvent): Promise<{ status: number; body: string }> {
  const admin = createAdminClient();

  let inboxId: number;
  const { data: inserted, error: inboxError } = await admin
    .from("payment_webhook_events")
    .insert({
      provider,
      event_id: event.eventId,
      event_type: event.type,
      payload: event.raw as object,
      signature_valid: event.valid,
    })
    .select("id")
    .single();

  if (inboxError) {
    if (inboxError.code !== "23505") return { status: 500, body: "inbox write failed" };
    // Replay: only re-run if the earlier attempt did not finish cleanly.
    const { data: prior } = await admin
      .from("payment_webhook_events")
      .select("id, processed_at, error, signature_valid")
      .eq("provider", provider)
      .eq("event_id", event.eventId)
      .single();
    if (!prior || !prior.signature_valid || (prior.processed_at && !prior.error)) return { status: 200, body: "duplicate" };
    inboxId = prior.id;
  } else {
    inboxId = inserted.id;
  }
  if (!event.valid) return { status: 401, body: "invalid signature" };

  let linkedPaymentId: string | null = null;
  const finish = (error?: string) =>
    admin
      .from("payment_webhook_events")
      .update({ processed_at: new Date().toISOString(), error: error ?? null, payment_id: linkedPaymentId })
      .eq("id", inboxId);

  if (!event.paymentId) {
    await finish("missing payment reference");
    return { status: 200, body: "no reference" };
  }
  const isUuid = /^[0-9a-f-]{36}$/i.test(event.paymentId);
  const { data: payment } = isUuid
    ? await admin.from("payments").select("*").eq("id", event.paymentId).maybeSingle()
    : { data: null };
  if (!payment) {
    await finish("unknown payment");
    return { status: 200, body: "unknown payment" };
  }
  linkedPaymentId = payment.id;

  if (event.status === "failed") {
    if (payment.status !== "captured") {
      await admin.from("payments").update({ status: "failed", failure_reason: "declined by gateway" }).eq("id", payment.id);
    }
    await finish();
    return { status: 200, body: "failed recorded" };
  }
  if (event.status !== "captured") {
    await finish();
    return { status: 200, body: "noted" };
  }
  if (event.amount != null && event.amount !== payment.amount) {
    await finish(`amount mismatch: expected ${payment.amount}, got ${event.amount}`);
    await admin.from("fraud_flags").insert({
      user_id: payment.user_id, entity_type: "payment", entity_id: payment.id, rule: "amount_mismatch",
      severity: "critical", score: 90, details: { expected: payment.amount, received: event.amount },
    });
    return { status: 200, body: "amount mismatch" };
  }

  await admin.from("payments").update({ provider_transaction_id: event.providerTransactionId }).eq("id", payment.id);
  const fn =
    payment.purpose === "wallet_topup" ? "credit_wallet_topup"
    : payment.purpose === "subscription" ? "activate_subscription"
    : "confirm_order_payment";
  const { error } = await admin.rpc(fn, { p_payment: payment.id });
  await finish(error?.message);
  if (error) return { status: 500, body: "processing failed" }; // gateway will retry; inbox row prevents double-apply
  return { status: 200, body: "ok" };
}
