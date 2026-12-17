# 08 — Payment Architecture

## 1. Gateway choice for Egypt

| Option | Egypt merchant onboarding | Methods | Verdict |
|---|---|---|---|
| **Paymob (Accept)** | Yes | Visa/MC, **Meeza**, mobile wallets (Vodafone Cash, Etisalat Cash, Orange, WE), Fawry reference, ValU/Souhoola installments, Apple Pay | **Primary** |
| Kashier / Geidea / Fawry Pay | Yes | Cards, wallets, Fawry | Fallback providers (same interface) |
| Stripe | **No** (Egypt not a supported country) | — | Only if a foreign entity is set up; the interface is Stripe-shaped so it's a one-file addition |

Fees are negotiated; typical Egyptian card pricing is in the ~2.5–3% + small fixed fee range — confirm with the PSP before modelling.

## 2. Components

```
Server Action ──startPayment()──► payments row (pending, idempotency_key)
      │                               │
      │                     PaymentProvider.createCheckout()
      ▼                               ▼
 redirect to hosted checkout  (Paymob Unified Checkout / mock /pay/:id)
                                      │
             Paymob ──HMAC-SHA512──► POST /api/webhooks/payments/paymob
                                      │ verifyWebhook()
                                      ▼
                   payment_webhook_events (UNIQUE provider,event_id)   ← replay stops here
                                      │ amount == payments.amount ?  (else fraud flag, stop)
                                      ▼
        credit_wallet_topup | activate_subscription | confirm_order_payment   (SQL, one transaction)
                                      ▼
                         transactions + ledger_entries (sum = 0)
```

Amounts are **always computed server-side** (SQL for orders; plan table for subscriptions; validated range for top-ups). The client never sends a price.

## 3. Flows supported

| Flow | Purpose | Money movement |
|---|---|---|
| Seller subscription | `subscription` | card: `gateway_clearing → revenue_subscription`; wallet: `wallet → revenue_subscription`; grants `seller` role, extends period by plan months |
| Product purchase | `order` | `source(−due) → escrow(+subtotal) + revenue_buyer_fee + revenue_delivery − promotions(discount)` |
| Auction "deposit" | wallet hold | top-up (`gateway_clearing → wallet`), then hold/release/capture (docs/07) |
| Refund | `refunds` | partial: `escrow → wallet/gateway`; full: reverse escrow, fees and delivery |
| Seller payout | `payout_requests` | request: `wallet → payouts_pending`; paid: `payouts_pending → bank_clearing`; rejected: back to wallet |
| Escrow release | cron | `escrow → seller wallet (net) + revenue_commission` |
| Cash on delivery | `order`, method `cod` | nothing is booked when the order is placed (orders under `cod_max_total`, default 1,500 EGP). On hand-off the courier confirms the cash: `cash_clearing(−total) → escrow + revenue_buyer_fee + revenue_delivery`. Refunds are blocked until the cash is collected |
| Refused delivery | `report_cod_refused` | no money moved; order cancelled, items relisted, buyer gets a strike (`profiles.cod_refusals`); at `cod_max_refusals` (default 2) COD is switched off for that buyer and a fraud flag is raised. Buyers can cancel their own COD order before dispatch without a strike |
| Plans | `subscription_plans` | Standard ($5, 30 items/month) and Premium ($15: 100 items/month, priority queues, ≥6 photos, 8% commission, buyers pay 50% delivery when every item in the order is from Premium sellers). The paid plan travels in `payments.metadata.plan_id`; switching plan starts a new period |

## 4. Transaction lifecycle & state diagrams

### Payment

```mermaid
stateDiagram-v2
  [*] --> pending: payments row created
  pending --> requires_action: hosted checkout created
  requires_action --> captured: webhook success (amount matches)
  requires_action --> failed: webhook declined
  failed --> requires_action: retry (new payment row)
  captured --> partially_refunded: refund < amount
  captured --> refunded: refund = amount
  partially_refunded --> refunded
```

### Order

```mermaid
stateDiagram-v2
  [*] --> pending_payment: create_checkout_order (15-min reservation)
  pending_payment --> cancelled: expire_unpaid_orders
  pending_payment --> paid: wallet / webhook
  [*] --> paid: auction settlement (prepaid)
  paid --> preparing: mark_packed
  preparing --> out_for_delivery: dispatch_shipment (OTP)
  out_for_delivery --> preparing: failed attempt
  out_for_delivery --> delivered: confirm_delivery(OTP)
  delivered --> completed: 72h window, no open ticket → escrow released
  paid --> refunded: full refund
  preparing --> refunded
  delivered --> refunded
```

### Refund

```mermaid
stateDiagram-v2
  [*] --> completed: destination = wallet
  [*] --> processing: destination = original_method
  processing --> completed: gateway OK
  processing --> completed: gateway refused → wallet fallback
```

### Payout

```mermaid
stateDiagram-v2
  [*] --> requested: request_payout (KYC verified, ≥ 200 EGP)
  requested --> paid: finance marks paid (transfer ref)
  requested --> rejected: funds returned to wallet
```

### Auction hold

```mermaid
stateDiagram-v2
  [*] --> active: place_hold (leader)
  active --> released: outbid / unsold / cancelled / settlement (losers)
  active --> captured: winner at settlement
```

## 5. Security requirements

- Webhook: signature verified with constant-time comparison **before** any processing; raw body used for mock HMAC; Paymob HMAC over the documented field order with `PAYMOB_HMAC_SECRET`.
- Replay protection: `UNIQUE(provider, event_id)`; a failed apply is retried only if the earlier attempt didn't finish cleanly.
- Amount/currency cross-check against our own `payments` row; mismatch ⇒ critical fraud flag, no fulfilment.
- Only the service role may call money primitives (`REVOKE EXECUTE … FROM authenticated`).
- Card data never touches our servers (hosted checkout ⇒ PCI DSS SAQ-A scope).
- Payout destinations stored masked; full details belong in the payout provider vault (`destination_ref`).
- Mock provider refused in production unless explicitly overridden.
- Secrets only in server env (Vercel encrypted env); `server-only` import guards service-role code.

## 6. Reconciliation process

Daily (automated view + finance review):

1. **Gateway vs ledger** — `finance_daily_reconciliation`: captured card payments per day vs `platform:gateway_clearing` inflows; `difference` must be 0. Investigate any non-zero day (late webhooks, fallbacks).
2. **PSP settlement file** — import Paymob's settlement report; match by `provider_transaction_id`; expected bank deposit = captured − refunds − PSP fees (book fees as `platform:psp_fees` adjustment).
3. **Wallet integrity** — `finance_wallet_drift` must return no rows (cached balances = ledger sums).
4. **Global** — `sum(ledger_entries.amount) = 0` (enforced per transaction; asserted in tests).
5. **Escrow** — `platform:escrow` balance = Σ price of paid/undelivered/within-window items − partial refunds.
6. **Webhook exceptions** — unprocessed/invalid-signature events listed on `/admin/finance`.
7. **Payouts** — `payouts_pending` = Σ requested-but-unsettled payouts; bank statement matched to `provider_reference`.

Month-end: export ledger by account for the accountant (ETA e-invoicing for fee/commission revenue).
