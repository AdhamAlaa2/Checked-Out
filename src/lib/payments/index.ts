import "server-only";
import { randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createMockProvider } from "./mock";
import { createPaymobProvider } from "./paymob";
import type { PaymentProvider } from "./types";

export function getPaymentProvider(name?: string, siteUrl?: string): PaymentProvider {
  const e = env();
  const provider = name ?? e.PAYMENTS_PROVIDER;
  if (provider === "paymob") {
    if (!e.PAYMOB_SECRET_KEY || !e.PAYMOB_PUBLIC_KEY || !e.PAYMOB_HMAC_SECRET || !e.PAYMOB_CARD_INTEGRATION_ID) {
      throw new Error("Paymob is selected but PAYMOB_* variables are missing");
    }
    return createPaymobProvider({
      secretKey: e.PAYMOB_SECRET_KEY,
      publicKey: e.PAYMOB_PUBLIC_KEY,
      hmacSecret: e.PAYMOB_HMAC_SECRET,
      cardIntegrationId: e.PAYMOB_CARD_INTEGRATION_ID,
      walletIntegrationId: e.PAYMOB_WALLET_INTEGRATION_ID,
    });
  }
  return createMockProvider({ siteUrl: siteUrl ?? e.NEXT_PUBLIC_SITE_URL, secret: e.PAYMENTS_WEBHOOK_SECRET });
}

type StartPaymentInput = {
  userId: string;
  email: string;
  name: string;
  phone?: string | null;
  amount: number;
  description: string;
  returnPath: string;
  metadata?: Record<string, string>;
} & (
  | { purpose: "order"; orderId: string }
  | { purpose: "subscription"; subscriptionId: string }
  | { purpose: "wallet_topup" }
);

/**
 * Creates the `payments` row FIRST (status pending, idempotency key), then
 * asks the gateway for a hosted checkout. Amounts are always computed on
 * the server — never trusted from the client.
 */
export async function startPayment(input: StartPaymentInput): Promise<string> {
  const site = await getSiteUrl();
  const admin = createAdminClient();
  const provider = getPaymentProvider(undefined, site);
  const paymentId = randomUUID();

  const { error } = await admin.from("payments").insert({
    id: paymentId,
    user_id: input.userId,
    purpose: input.purpose,
    order_id: input.purpose === "order" ? input.orderId : null,
    subscription_id: input.purpose === "subscription" ? input.subscriptionId : null,
    amount: input.amount,
    method: "card",
    provider: provider.name,
    idempotency_key: `${input.purpose}:${paymentId}`,
    metadata: input.metadata ?? {},
  });
  if (error) throw new Error(error.message);

  const session = await provider.createCheckout({
    paymentId,
    amount: input.amount,
    currency: "EGP",
    description: input.description,
    customer: { email: input.email, name: input.name, phone: input.phone },
    returnUrl: `${site}${input.returnPath}`,
    webhookUrl: `${site}/api/webhooks/payments/${provider.name}`,
  });
  await admin.from("payments").update({ provider_intent_id: session.providerIntentId, status: "requires_action" }).eq("id", paymentId);
  return session.redirectUrl;
}
