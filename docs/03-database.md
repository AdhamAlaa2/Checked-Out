# 03 — Database: ERD, Schema, Indexes, Performance

The full SQL (CREATE TABLE, constraints, indexes, functions, RLS) is in [`supabase/migrations/`](../supabase/migrations). It is verified two ways:

- `scripts/verify-db.sh` — vanilla PostgreSQL 16 + Supabase stubs, then `supabase/tests/10_end_to_end.sql`
- `npx supabase start` — real Supabase (PostgreSQL 17), same test

| Migration | Contents |
|---|---|
| `…0001_extensions_enums` | pgcrypto, pg_trgm, citext (in `extensions` schema); all enums; `short_code()` |
| `…0002_identity` | roles, profiles, user_roles, identity_verifications, RBAC helpers, new-user trigger, public seller view |
| `…0003_catalog` | brands, categories (measurement templates), item_submissions, products (+search vector), product_measurements, product_images, authentication_reports, quality_reports, product_defects, product_events, wishlists |
| `…0004_commerce` | delivery_zones, shipping_addresses, cart_items, orders, order_items, shipments |
| `…0005_payments_ledger` | platform_settings, notifications, subscription_plans, seller_subscriptions, payments, payment_webhook_events, wallets, transactions, ledger_entries, wallet_holds, refunds, payout_requests + money functions |
| `…0006_operations` | support_tickets, ticket_messages, staff_tasks, inventory_locations, inventory_movements, fraud_flags, risk_events, seller_reviews, audit_logs + audit triggers |
| `…0007_workflows` | intake → authentication → quality → photography; checkout; fulfilment; refunds |
| `…0008_auctions` | auctions, auction_bids, bid history view, increments, `seller_decide`, `place_bid`, settlement, cron entry points |
| `…0009_rls` | RLS on every table, column-level UPDATE grants, function EXECUTE grants |
| `…0010_storage` | buckets + object policies |
| `…0011_cron` | pg_cron schedule (if available) |
| `…0012_reporting` | finance views (security_invoker) |

## 1. ERD

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "1:1"
  PROFILES ||--o{ USER_ROLES : has
  ROLES ||--o{ USER_ROLES : grants
  PROFILES ||--o{ IDENTITY_VERIFICATIONS : submits
  PROFILES ||--o{ SELLER_SUBSCRIPTIONS : holds
  SUBSCRIPTION_PLANS ||--o{ SELLER_SUBSCRIPTIONS : priced_by
  PROFILES ||--|| WALLETS : owns
  PROFILES ||--o{ SHIPPING_ADDRESSES : has
  DELIVERY_ZONES ||--o{ SHIPPING_ADDRESSES : in

  PROFILES ||--o{ ITEM_SUBMISSIONS : "seller submits"
  ITEM_SUBMISSIONS ||--|| PRODUCTS : "becomes (on intake)"
  BRANDS ||--o{ PRODUCTS : brand
  CATEGORIES ||--o{ PRODUCTS : category
  CATEGORIES ||--o{ CATEGORIES : parent
  PRODUCTS ||--o{ PRODUCT_MEASUREMENTS : measured
  PRODUCTS ||--o{ PRODUCT_IMAGES : photographed
  PRODUCTS ||--o{ AUTHENTICATION_REPORTS : authenticated
  PRODUCTS ||--o{ QUALITY_REPORTS : graded
  QUALITY_REPORTS ||--o{ PRODUCT_DEFECTS : lists
  PRODUCTS ||--o{ PRODUCT_EVENTS : history
  INVENTORY_LOCATIONS ||--o{ PRODUCTS : stored_in
  PRODUCTS ||--o{ INVENTORY_MOVEMENTS : moves

  PRODUCTS ||--o{ AUCTIONS : "auctioned (≤1 live)"
  AUCTIONS ||--o{ AUCTION_BIDS : receives
  AUCTION_BIDS }o--|| WALLET_HOLDS : secured_by
  WALLETS ||--o{ WALLET_HOLDS : holds

  PROFILES ||--o{ ORDERS : buys
  ORDERS ||--o{ ORDER_ITEMS : contains
  PRODUCTS ||--o{ ORDER_ITEMS : "sold as (≤1 live)"
  ORDERS ||--|| SHIPMENTS : shipped_by
  AUCTIONS ||--o| ORDERS : "settles into"
  ORDERS ||--o{ PAYMENTS : paid_by
  SELLER_SUBSCRIPTIONS ||--o{ PAYMENTS : paid_by
  PAYMENTS ||--o{ PAYMENT_WEBHOOK_EVENTS : confirmed_by
  ORDERS ||--o{ REFUNDS : refunded
  PROFILES ||--o{ PAYOUT_REQUESTS : withdraws

  TRANSACTIONS ||--|{ LEDGER_ENTRIES : "balanced legs"
  WALLETS ||--o{ LEDGER_ENTRIES : posts_to

  PROFILES ||--o{ SUPPORT_TICKETS : opens
  SUPPORT_TICKETS ||--o{ TICKET_MESSAGES : thread
  STAFF_TASKS }o--o| PRODUCTS : about
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES ||--o{ FRAUD_FLAGS : flagged
  PROFILES ||--o{ RISK_EVENTS : fingerprint
```

## 2. Table catalogue (requested tables → implementation)

| Requested | Table(s) | PK | Key FKs / constraints |
|---|---|---|---|
| Users | `auth.users` (Supabase) | uuid | — |
| Profiles | `profiles` | = auth user id | email citext unique, phone E.164 unique, status, kyc_status, risk_score 0–100 |
| Roles | `roles`, `user_roles` | code / (user_id, role) | 10 roles, `is_staff` flag |
| SellerSubscriptions | `subscription_plans`, `seller_subscriptions` | uuid | one live sub per user (partial unique), period end > start |
| Products | `products` | uuid, `sku` unique | submission_id unique; listed ⇒ price; listed/sold ⇒ authentic; quality in 0.5 steps |
| ProductMeasurements | `product_measurements` | uuid | unique(product, name), 0 < mm < 5000 |
| ProductImages | `product_images` | uuid | kind, is_public, sort_order |
| AuthenticationReports | `authentication_reports` | uuid | one `is_current` per product; confidence 0–100 |
| QualityReports | `quality_reports` + `product_defects` | uuid | one current per product; recommended_price > 0 |
| Brands | `brands` | uuid | unique lower(name), tier, requires_expert_auth |
| Categories | `categories` | uuid | self-FK parent, measurement_template text[] |
| Auctions | `auctions` | uuid | ≤1 live per product; reserve ≥ start; duration ∈ {7,14,21,28} |
| AuctionBids | `auction_bids` (+ `auction_bid_history` view) | uuid | max_amount ≥ amount; hold_id |
| Orders | `orders`, `order_items` | uuid, `code` | `total = subtotal + fee + delivery − discount`; ≤1 live order item per product; net = price − commission |
| Payments | `payments`, `payment_webhook_events` | uuid / identity | idempotency_key unique; (provider, intent) unique; purpose ⇒ reference |
| Refunds | `refunds` | uuid | amount > 0; destination wallet/original |
| Wallets | `wallets`, `wallet_holds` | uuid | available ≥ 0, held ≥ 0; one active hold per user per auction |
| Transactions | `transactions`, `ledger_entries` | uuid / identity | legs sum to 0 (deferred constraint trigger); entries append-only |
| ShippingAddresses | `shipping_addresses` | uuid | one default per user; zone FK; E.164 phone |
| DeliveryZones | `delivery_zones` | uuid | code unique, eta max ≥ min |
| Notifications | `notifications` | uuid | channels[] |
| SupportTickets | `support_tickets`, `ticket_messages` | uuid | SLA trigger, internal notes |
| **Added** | `item_submissions`, `product_events`, `wishlists`, `cart_items`, `shipments`, `payout_requests`, `staff_tasks`, `inventory_locations`, `inventory_movements`, `fraud_flags`, `risk_events`, `seller_reviews`, `identity_verifications`, `platform_settings`, `audit_logs` | | |

## 3. Index recommendations (all implemented)

| Query pattern | Index |
|---|---|
| Storefront "newest listed" | `idx_products_storefront (status, listed_at desc) WHERE status IN ('listed','in_auction')` — partial, stays small |
| Filter by brand / category / seller | `(brand_id, status)`, `(category_id, status)`, `(seller_id, status)` |
| Price range sort | `idx_products_price (price) WHERE listed/in_auction` |
| Full-text search | GIN on `search_vector` (weighted title/brand A, category B, material/colour/size C, description D) |
| Fuzzy title / name | GIN trigram on `products.title`, `brands.name`, `profiles.full_name` |
| Expire reservations | `idx_products_reserved (reserved_until) WHERE status='reserved'`; `idx_orders_pending_due` |
| Auctions ending soon / cron settle | `idx_auctions_live_ending (ends_at) WHERE status='live'` |
| Leading bid lookup | `idx_bids_active (auction_id) WHERE status='active'` |
| Escrow release cron | `idx_orders_return_window (return_window_ends_at) WHERE status='delivered'` |
| Work queues | `idx_tasks_queue (type, status, priority, created_at) WHERE open` + `FOR UPDATE SKIP LOCKED` |
| Support queue | `idx_tickets_queue (status, priority, created_at) WHERE open` |
| Wallet statement | `idx_ledger_wallet (wallet_id, created_at desc)` |
| Webhook replays | `UNIQUE (provider, event_id)`; `idx_webhooks_unprocessed` |
| Fraud velocity | `idx_risk_events_user (user_id, action, created_at desc)`, by ip, by device |
| Unread badge | `idx_notifications_unread (user_id) WHERE read_at IS NULL` |

## 4. Performance recommendations

1. **Keep RLS predicates index-friendly.** Policies use `auth.uid()` equality on indexed owner columns; role checks go through `STABLE SECURITY DEFINER` helpers (`has_role`, `is_staff`) evaluated once per statement. For hot paths wrap as `(select auth.uid())` if query plans show per-row evaluation.
2. **Denormalise the listing card** (`quality_score`, `condition_grade`, `defect_count`, `primary_image_url`, `price`) onto `products` so the grid is a single-table query.
3. **Counters via triggers** (`wishlist_count`, `defect_count`) instead of `count(*)` on hot pages.
4. **Use exact counts sparingly** — switch shop pagination to `count: "estimated"` beyond ~50k rows.
5. **Partition append-only tables** (`ledger_entries`, `product_events`, `audit_logs`, `risk_events`, `notifications`) by month once > 10M rows; keep 13 months hot.
6. **Connection pooling:** server code uses Supabase's HTTP API (PostgREST) — no pool exhaustion from serverless functions. Direct SQL from workers must go through Supavisor (transaction mode).
7. **Vacuum/analyse** hot tables (`auctions`, `wallets`) — autovacuum `scale_factor` 0.02 for them.
8. **Monitor** with `pg_stat_statements`; alert on p95 > 100 ms and on `finance_wallet_drift` returning any row.
9. **Images:** store only paths/URLs; serve via CDN with `next/image` (AVIF/WebP, responsive `sizes`).
