# 07 — Auction Engine Specification

Implementation: [`supabase/migrations/20260101000008_auctions.sql`](../supabase/migrations/20260101000008_auctions.sql). Tested in `supabase/tests/10_end_to_end.sql` and the browser E2E run.

## 1. Model

- **Seller chooses** at assessment approval: duration **7 / 14 / 21 / 28 days**, starting bid (default 50% of recommended price, min 100 EGP), optional hidden **reserve**.
- **Proxy (maximum) bidding**: a bidder enters the most they will pay; the engine bids the minimum needed to keep them leading. Maximums are private (`auction_bids.max_amount` is only readable by its owner; the public `auction_bid_history` view hides it and aliases bidders).
- **Funds are held from the wallet**, not the card. Card authorisations expire after ~7 days on most schemes; our auctions last up to 28 days. Buyers top up their wallet by card/mobile wallet first.
- **Only the leader holds funds.** When outbid, the hold is released (refunded to available balance) instantly and the bidder is notified. At settlement any remaining holds are released defensively.
- **The winner is charged automatically**: their hold is captured and a **paid** order is created — no second checkout. Delivery goes to their default address (required before bidding).

## 2. Bid increment rules

| Current price (EGP) | Minimum increment |
|---|---|
| < 500 | 25 |
| 500 – 999 | 50 |
| 1,000 – 4,999 | 100 |
| 5,000 – 9,999 | 250 |
| 10,000 – 49,999 | 500 |
| ≥ 50,000 | 1,000 |

`min_next = start_price` if no bids, else `current_price + increment(current_price)`. Mirrored client-side in `bid-panel.tsx` for the placeholder only; the server is authoritative.

## 3. `place_bid(auction, max, device_id, ip)` algorithm

```
authenticate; account must be active
velocity: ≤ 10 bids/min/user  (risk_events)            → P0429
LOCK auction row FOR UPDATE                              (serialises all bids on a lot)
auction live and now < ends_at; bidder ≠ seller
bidder has default address in an active zone
hold_needed(max) = max + 5% buyer fee + zone delivery fee

if bidder is current leader:
    require max > current max; release old hold; place new hold; update ceiling → "max_raised"
require max ≥ min_next                                   → P0003
if no leader:            place hold; price = start_price; bidder leads
elif max > leader.max:   place hold; price = min(max, leader.max + inc(leader.max));
                         leader → outbid, release leader hold, notify
else (proxy defends):    no hold; challenger bid recorded as outbid at their max;
                         leader auto-bid at min(leader.max, max + inc(max)); ties → earlier bid
bid_count += 1 (or 2 when proxy auto-bids); bidder_count on first bid
anti-sniping: if ends_at − now < 300 s and extensions < 24 → ends_at = now + 300 s
mirror price to products.price
shill check: bidder shares device_id or IP with the seller in last 30 days → fraud flag (high)
return {result, current_price, ends_at, min_next, extended}
```

Insufficient wallet balance surfaces as `P0001 insufficient wallet balance` from the ledger `CHECK` constraint — atomic, race-free.

## 4. Payment hold process (ledger legs)

| Event | Legs (sum = 0) |
|---|---|
| Hold | `wallet_available −H`, `wallet_held +H` |
| Release (outbid / cancel / unsold) | `wallet_held −H`, `wallet_available +H` |
| Capture (win, total T ≤ H) | `wallet_held −H`, `platform:escrow +T`, `wallet_available +(H−T)` |
| Fee reclass | `platform:escrow −(fee+delivery)`, `revenue_buyer_fee +fee`, `revenue_delivery +delivery` |
| Escrow release (72 h after delivery) | `platform:escrow −price`, seller `wallet_available +net`, `revenue_commission +commission` |

`wallet_holds` has a partial unique index: one active hold per user per auction.

## 5. Settlement & refunds

`run_scheduled_jobs()` every minute (pg_cron) → `run_auction_jobs()`:

1. `scheduled → live` when `starts_at ≤ now`.
2. For each live auction with `ends_at ≤ now` (batch 200, `settle_auction` re-checks under lock):
   - **No bids or reserve not met → `unsold`**: release all holds, mark bids lost, product back to seller decision (relist fixed or re-auction), notify seller and top bidder.
   - **Winner**: create order (source `auction`, `prepaid_amount = total`), capture hold, reclass fees, payment row (`wallet`), release all other holds, mark bids won/lost, `finalize_paid_order` (product sold, shipment + packing task), notify winner, seller and every losing bidder ("any held funds are back in your wallet").
3. **Losing bidders' refunds** are wallet releases (instant). Customers who want money back on their card request a wallet withdrawal/refund via support (Phase 2: self-serve "refund to original top-up card" within 90 days).

## 6. Auction extension during late bids

- Window 300 s, extension 300 s, max 24 extensions (2 h) — all in `platform_settings`.
- The extension is computed inside the same locked transaction as the bid, so two simultaneous late bids cannot both miss it.
- The UI shows "Extended N×"; realtime pushes the new `ends_at` to every viewer.

## 7. Fraud protection

| Threat | Control |
|---|---|
| Seller bidding on own lot | Hard block in `place_bid` |
| Shill bidding via second account | Device cookie (`co_did`, httpOnly) + IP match against seller's recent `risk_events` → fraud flag; admin can cancel the auction |
| Bid spam / scripted bidding | 10 bids/min/user; edge rate limit recommended (Vercel WAF / Upstash) |
| Winner walks away | Impossible: funds are captured from the hold |
| Fake high bids to scare bidders | Every bid must be fully funded |
| Bid retraction abuse | No retraction; admin cancel only, audit-logged |
| Account takeover to bid | Supabase Auth, suspended accounts blocked, wallet freeze on suspension |
| Collusion rings | Phase 2 AI model on `auction_bids` × `risk_events` graph (docs/10-ai-features.md) |

## 8. Realtime

`auctions` is in the `supabase_realtime` publication; `BidPanel` subscribes to `UPDATE` on its row (RLS-filtered) and also remounts after server refresh, so price, bid count and `ends_at` stay current without polling.
