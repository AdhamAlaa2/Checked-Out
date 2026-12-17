import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentProvider } from "./types";

/**
 * Local/dev provider. Redirects to /pay/[paymentId] (a fake hosted page)
 * which posts an HMAC-signed event to our own webhook endpoint, so the
 * full webhook -> ledger path is exercised without a real gateway.
 */
export function signMockPayload(body: string, secret: string) {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function createMockProvider(opts: { siteUrl: string; secret: string }): PaymentProvider {
  return {
    name: "mock",
    async createCheckout(input) {
      return { redirectUrl: `${opts.siteUrl}/pay/${input.paymentId}`, providerIntentId: `mock_${input.paymentId}` };
    },
    async verifyWebhook({ headers, rawBody }) {
      const sig = headers.get("x-mock-signature") ?? "";
      const expected = signMockPayload(rawBody, opts.secret);
      const valid = sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
      const body = JSON.parse(rawBody) as { id: string; paymentId: string; success: boolean; amount: number };
      return {
        valid,
        eventId: body.id,
        type: "transaction",
        paymentId: body.paymentId,
        providerTransactionId: `mock_txn_${body.id}`,
        amount: body.amount,
        status: body.success ? "captured" : "failed",
        raw: body,
      };
    },
    async refund({ providerTransactionId }) {
      return { ok: true, providerRefundId: `mock_refund_${providerTransactionId}` };
    },
  };
}
