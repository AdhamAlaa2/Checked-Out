# 04 — API Specification

The web app has **three API surfaces**:

1. **Postgres RPC functions** (`supabase.rpc`) — the domain API. Every state change and money movement. Callable via PostgREST at `POST /rest/v1/rpc/<name>` with the user's JWT, so a future mobile app uses exactly the same API.
2. **Next.js Server Actions** (`src/lib/actions/*`) — thin adapters: zod validation → role check → RPC → revalidate/redirect.
3. **Route handlers** — webhooks, cron, health, auth callback.

Reads go through PostgREST tables/views governed by RLS (`GET /rest/v1/products?select=…`).

Conventions: amounts are **integer piasters**; ids are UUIDs; errors are raised as Postgres exceptions with human-readable messages (mapped by `friendlyError()`); custom SQLSTATEs: `P0001` insufficient funds, `P0002` item unavailable, `P0003` bid too low, `P0429` rate limited, `42501` forbidden, `28000` unauthenticated.

## 1. Route handlers

| Method & path | Auth | Purpose |
|---|---|---|
| `POST /api/webhooks/payments/{mock\|paymob}` | Gateway signature (HMAC-SHA256 mock / HMAC-SHA512 Paymob `?hmac=`) | Verify → inbox (idempotent) → amount check → apply. 200 on duplicate/unknown, 401 invalid signature, 500 to make the gateway retry a failed apply |
| `GET /api/cron` | `Authorization: Bearer $CRON_SECRET` (constant-time compare) | Runs `run_scheduled_jobs()` → `{started, settled, expired_orders, completed_orders}` |
| `GET /api/health` | none | Liveness |
| `GET /auth/callback?code&next` | Supabase code | Exchange code for session; `next` must be a same-origin path |

## 2. Domain RPCs

### Catalog & inspection pipeline

| Function | Caller role | Effect |
|---|---|---|
| *insert* `item_submissions` (table, RLS) | seller with active subscription | Creates `SUB-` request; trigger queues an intake task |
| `receive_submission(p_submission, p_location_code)` → product id | warehouse | Creates product (`CO-` SKU) in `draft`, bins it, queues authentication (luxury = P2) |
| `record_authentication(p_product, p_result, p_brand_verified, p_confidence, p_methods[], p_serial?, p_notes?, p_brand?)` | authenticator | authentic (≥80, brand verified) → quality; counterfeit → reject + fraud flag; inconclusive → re-queue P1 |
| `record_quality(p_product, p_score, p_grade, p_summary, p_material, p_fit, p_color, p_size_label, p_recommended_price, p_rationale, p_measurements jsonb, p_defects jsonb, p_description?, p_gender?)` | quality_inspector | Validates the category measurement template; writes report, mm measurements, defects; score < 2 rejects |
| `complete_photography(p_product)` | photographer | Requires ≥ 3 public photos → `pending_seller_approval`, notifies seller |
| `seller_decide(p_submission, p_accept, p_listing_type, p_duration_days?, p_start_price?, p_reserve_price?)` | owning seller | Fixed: list at recommended price. Auction: create live auction (7/14/21/28 days). Reject: return task |
| `claim_next_task(p_type)` → `staff_tasks` | role for that queue | FIFO by priority with `SKIP LOCKED` |

### Checkout & fulfilment

| Function | Caller | Effect |
|---|---|---|
| `create_checkout_order(p_product_ids[], p_address, p_note?)` → order id | buyer | Locks items (id order), validates availability/zone, computes subtotal + 5% fee + zone fee, reserves 15 min |
| `pay_order_with_wallet(p_order)` | buyer (owner) | Debits wallet, books escrow + revenue, marks paid, creates shipment + packing task |
| `confirm_order_payment(p_payment)` | service role (webhook) | Same booking from `gateway_clearing`; a late payment on an expired order is auto-credited to the wallet |
| `expire_unpaid_orders()` | service role (cron) | Cancels timed-out checkouts, relists items |
| `mark_packed(p_order)` | warehouse | → `preparing`, queues delivery |
| `dispatch_shipment(p_order, p_courier?)` → OTP | delivery/warehouse | → `out_for_delivery`, stores bcrypt(OTP), notifies buyer with code |
| `confirm_delivery(p_order, p_otp, p_proof_path?)` | delivery | OTP must match → `delivered`, 72 h window |
| `report_delivery_failure(p_order, p_reason)` | delivery | Re-queue P1 |
| `complete_due_orders()` | service role (cron) | After window & no open ticket: escrow → seller wallet (net), commission → revenue |

### Auctions

| Function | Caller | Effect |
|---|---|---|
| `place_bid(p_auction, p_max_amount, p_device_id?, p_ip?)` → `{result, current_price, ends_at, min_next, extended}` | buyer | Proxy bid, wallet hold, anti-sniping, shill check. `result ∈ leading, outbid, max_raised` |
| `settle_auction(p_auction)` → `settled \| unsold \| skipped` | service role | Captures winner hold, creates **paid** order, releases everyone else |
| `run_auction_jobs()` / `run_scheduled_jobs()` | service role (cron) | Start scheduled, settle ended (batch 200) |
| `cancel_auction(p_auction, p_reason)` | admin | Releases all holds, returns product to seller decision |

### Money

| Function | Caller | Effect |
|---|---|---|
| `credit_wallet_topup(p_payment)` | service role | Gateway → wallet |
| `activate_subscription(p_payment)` | service role | Extends period, grants `seller` role, books revenue |
| `request_payout(p_amount, p_method, p_destination_masked, p_destination_ref?)` | seller, KYC verified | Wallet → `payouts_pending` (min 200 EGP) |
| `settle_payout(p_payout, p_paid, p_reference?, p_reason?)` | finance | Paid → bank clearing; rejected → back to wallet |
| `issue_refund(p_order, p_amount, p_destination, p_reason, p_full)` → refund id | finance/support | Partial (≤ subtotal, from escrow) or full (reverses fees, cancels items); wallet = instant |
| `complete_provider_refund(p_refund, p_provider_refund_id, p_success)` | service role | Finalises card refund, or falls back to wallet |
| `post_transaction(...)`, `place_hold`, `release_hold`, `capture_hold` | **service role only** | Ledger primitives — not executable by clients |

## 3. Server Actions (web)

| Module | Actions |
|---|---|
| `(auth)/actions.ts` | `signUp` (name, email, EG mobile, password ≥10 w/ letter+digit, intent buyer/seller/both), `signIn` (generic error), `sendPasswordReset` (no enumeration), `signOut` |
| `lib/actions/shop.ts` | `addToCart`, `removeFromCart`, `toggleWishlist`, `placeBid` (reads IP + `co_did` device cookie) |
| `lib/actions/checkout.ts` | `placeOrder` (wallet or card), `retryOrderPayment` |
| `lib/actions/account.ts` | `addAddress`, `setDefaultAddress`, `deleteAddress`, `updateProfile`, `markAllNotificationsRead`, `topUpWallet`, `createTicket`, `replyTicket` |
| `lib/actions/seller.ts` | `subscribe` (card/wallet), `toggleAutoRenew`, `submitItem` (only own storage paths accepted), `decideAssessment`, `requestPayout` (masks destination), `submitKyc` |
| `lib/actions/staff.ts` | `receiveSubmission`, `recordAuthentication`, `recordQuality`, `addProductImage`, `deleteProductImage`, `completePhotography`, `markPacked`, `dispatchShipment`, `confirmDelivery`, `reportDeliveryFailure`, `claimNextTask`, `updateTicket` |
| `lib/actions/admin.ts` | `setRole`, `setUserStatus` (freezes wallet), `reviewKyc`, `cancelAuction`, `issueRefund` (+ gateway call), `settlePayout`, `reviewFraudFlag` (confirm high ⇒ suspend), `assignTask`, `updateSetting` (audited) |

Every action returns `ActionState = { ok, message?, fieldErrors? } | null` for `useActionState`.

## 4. Read endpoints (PostgREST examples)

```http
GET /rest/v1/products?select=id,slug,title,price,quality_score,brand:brands!inner(name,slug)&status=in.(listed,in_auction)&brand.slug=eq.nike&order=listed_at.desc&limit=24
GET /rest/v1/products?search_vector=wfts(simple).nike%20oversized
GET /rest/v1/auction_bid_history?auction_id=eq.{id}&order=created_at.desc     # public, no max_amount
GET /rest/v1/seller_sales                                                         # seller's own, no buyer PII
GET /rest/v1/finance_daily_reconciliation                                         # finance/admin only (security_invoker)
```

## 5. Payment provider interface

```ts
interface PaymentProvider {
  name: "mock" | "paymob";
  createCheckout(input: { paymentId; amount; currency: "EGP"; description; customer; returnUrl; webhookUrl; method? }): Promise<{ redirectUrl; providerIntentId }>;
  verifyWebhook(req: { headers; rawBody; url }): Promise<{ valid; eventId; type; paymentId; providerTransactionId; amount; status: "captured"|"failed"|"pending"|"refunded"; raw }>;
  refund(input: { providerTransactionId; amount }): Promise<{ ok; providerRefundId?; error? }>;
}
```

Adding Stripe (for a non-Egyptian entity) = one file implementing this interface: Checkout Session in `createCheckout`, `stripe.webhooks.constructEvent` in `verifyWebhook`, Refunds API in `refund`.

## 6. Future public REST (mobile app, Phase 2)

Mobile clients use the same PostgREST + RPC endpoints with Supabase Auth JWTs. A versioned BFF (`/api/v1/*`) is only needed for aggregation (home feed) and push-token registration.
