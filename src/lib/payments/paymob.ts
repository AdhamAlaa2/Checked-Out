import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentProvider, VerifiedEvent } from "./types";

/**
 * Paymob (Accept) — Egypt's most widely used gateway: cards, Meeza, mobile
 * wallets (Vodafone Cash, etc.), Fawry reference codes, ValU/installments.
 * Uses the Intention API + Unified Checkout.
 * Docs: https://developers.paymob.com  (verify field names against the
 * current API version before going live).
 */
const BASE = "https://accept.paymob.com";

// Field order Paymob uses to compute the transaction-callback HMAC (SHA-512).
const HMAC_FIELDS = [
  "amount_cents", "created_at", "currency", "error_occured", "has_parent_transaction", "id",
  "integration_id", "is_3d_secure", "is_auth", "is_capture", "is_refunded", "is_standalone_payment",
  "is_voided", "order.id", "owner", "pending", "source_data.pan", "source_data.sub_type",
  "source_data.type", "success",
] as const;

function pick(obj: unknown, path: string): string {
  const v = path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
  return v === undefined || v === null ? "" : String(v);
}

export function createPaymobProvider(cfg: {
  secretKey: string;
  publicKey: string;
  hmacSecret: string;
  cardIntegrationId: number;
  walletIntegrationId?: number;
}): PaymentProvider {
  return {
    name: "paymob",

    async createCheckout(input) {
      const integration = input.method === "mobile_wallet" && cfg.walletIntegrationId ? cfg.walletIntegrationId : cfg.cardIntegrationId;
      const [first, ...rest] = input.customer.name.split(" ");
      const res = await fetch(`${BASE}/v1/intention/`, {
        method: "POST",
        headers: { Authorization: `Token ${cfg.secretKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: input.amount,
          currency: input.currency,
          payment_methods: [integration],
          items: [{ name: input.description.slice(0, 50), amount: input.amount, quantity: 1 }],
          billing_data: {
            first_name: first || "Customer",
            last_name: rest.join(" ") || "-",
            email: input.customer.email,
            phone_number: input.customer.phone || "+200000000000",
            country: "EG",
          },
          special_reference: input.paymentId,
          notification_url: input.webhookUrl,
          redirection_url: input.returnUrl,
        }),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Paymob intention failed (${res.status})`);
      const data = (await res.json()) as { id: string; client_secret: string };
      return {
        providerIntentId: String(data.id),
        redirectUrl: `${BASE}/unifiedcheckout/?publicKey=${encodeURIComponent(cfg.publicKey)}&clientSecret=${encodeURIComponent(data.client_secret)}`,
      };
    },

    async verifyWebhook({ rawBody, url }): Promise<VerifiedEvent> {
      const body = JSON.parse(rawBody) as { type?: string; obj?: Record<string, unknown> };
      const obj = body.obj ?? {};
      const received = url.searchParams.get("hmac") ?? "";
      const concatenated = HMAC_FIELDS.map((f) => pick(obj, f)).join("");
      const expected = createHmac("sha512", cfg.hmacSecret).update(concatenated).digest("hex");
      const valid = received.length === expected.length && timingSafeEqual(Buffer.from(received), Buffer.from(expected));

      const success = pick(obj, "success") === "true";
      const pending = pick(obj, "pending") === "true";
      const refunded = pick(obj, "is_refunded") === "true";
      const reference = pick(obj, "order.merchant_order_id") || pick(obj, "special_reference") || null;
      return {
        valid,
        eventId: `${body.type ?? "TRANSACTION"}:${pick(obj, "id")}:${pick(obj, "updated_at") || pick(obj, "created_at")}`,
        type: body.type ?? "TRANSACTION",
        paymentId: reference,
        providerTransactionId: pick(obj, "id") || null,
        amount: Number(pick(obj, "amount_cents")) || null,
        status: refunded ? "refunded" : success ? "captured" : pending ? "pending" : "failed",
        raw: body,
      };
    },

    async refund({ providerTransactionId, amount }) {
      const res = await fetch(`${BASE}/api/acceptance/void_refund/refund`, {
        method: "POST",
        headers: { Authorization: `Token ${cfg.secretKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ transaction_id: providerTransactionId, amount_cents: amount }),
        cache: "no-store",
      });
      if (!res.ok) return { ok: false, error: `Paymob refund failed (${res.status})` };
      const data = (await res.json()) as { id?: number | string; success?: boolean };
      return data.success === false ? { ok: false, error: "Refund declined" } : { ok: true, providerRefundId: String(data.id ?? "") };
    },
  };
}
