/**
 * Gateway-agnostic payment contract. Every provider (Paymob today; Stripe,
 * Fawry, Kashier or Geidea tomorrow) implements this interface, so the
 * rest of the app never talks to a gateway directly.
 */
export interface CheckoutInput {
  paymentId: string;          // our payments.id — echoed back by the gateway
  amount: number;             // piasters
  currency: "EGP";
  description: string;
  customer: { email: string; name: string; phone?: string | null };
  returnUrl: string;
  webhookUrl: string;
  method?: "card" | "mobile_wallet";
}

export interface CheckoutSession {
  redirectUrl: string;
  providerIntentId: string;
}

export type ProviderEventStatus = "captured" | "failed" | "pending" | "refunded";

export interface VerifiedEvent {
  valid: boolean;
  eventId: string;
  type: string;
  paymentId: string | null;           // our id (special_reference / metadata)
  providerTransactionId: string | null;
  amount: number | null;
  status: ProviderEventStatus;
  raw: unknown;
}

export interface RefundResult {
  ok: boolean;
  providerRefundId?: string;
  error?: string;
}

export interface PaymentProvider {
  readonly name: "mock" | "paymob";
  createCheckout(input: CheckoutInput): Promise<CheckoutSession>;
  verifyWebhook(req: { headers: Headers; rawBody: string; url: URL }): Promise<VerifiedEvent>;
  refund(input: { providerTransactionId: string; amount: number }): Promise<RefundResult>;
}
