# 01 — Business Plan

> Checked Out: a managed, authentication-first resale marketplace for pre-owned clothing, shoes, bags, luxury items and accessories. Launch market: Cairo, Sheikh Zayed and 6th of October (Greater Cairo / Giza).

## 1. Problem & positioning

| Problem in Egypt today | Checked Out answer |
|---|---|
| Facebook groups / Instagram / OLX: counterfeits are common, buyers can't verify | Every item physically authenticated in-house before listing |
| "Size L" means nothing across brands and after washing | Exact flat measurements in **millimetres** per category template |
| Seller photos hide flaws | Studio photos of the actual item, including every recorded flaw |
| Cash-on-delivery disputes, no-shows | Prepaid only; escrow held until 72h after delivery |
| Sellers spend hours chatting, haggling, shipping | Consignment model: seller drops item, we do everything |

Positioning: **"StockX-grade trust, Zara-grade experience, Egyptian prices."** Managed marketplace (consignment), not a classifieds site.

## 2. Business model

Hybrid **managed consignment marketplace**:

1. Seller pays a **$5/month membership** (charged in EGP, default 250 EGP — configurable in `subscription_plans`).
2. Seller submits an item request and hands the item over (drop-off or pickup).
3. Our specialists authenticate, grade (0–5), measure (mm), document defects, photograph, and **recommend a price**.
4. Seller **accepts** (goes live, fixed price or 1–4 week auction) or **rejects** (item returned).
5. Buyer pays **item price + delivery fee + 5% platform fee**. Money is held in **escrow**.
6. After delivery + 72h protection window, proceeds (minus commission) are released to the seller's wallet; seller withdraws via InstaPay / bank / mobile wallet.

Inventory stays in our warehouse until sold → one shipment per order, fast delivery, full custody chain.

## 3. Revenue streams

| # | Stream | Default | Where configured | Notes |
|---|---|---|---|---|
| 1 | Seller membership | $5/mo ≈ 250 EGP | `subscription_plans.price` | Recurring, predictable; covers intake cost |
| 2 | Buyer platform fee | 5% of item price | `platform_settings.buyer_fee_bps = 500` | Framed as "buyer protection" |
| 3 | Seller commission | 10% of sale | `platform_settings.seller_commission_bps = 1000` | **Recommended** addition — see unit economics; set 0 to disable |
| 4 | Delivery fee | 60–75 EGP per order | `delivery_zones.fee` | Margin over courier cost |
| 5 | Auction premium (Phase 2) | featured auction slots | — | Homepage placement |
| 6 | Luxury authentication certificate (Phase 2) | 300–1,500 EGP | — | Standalone service for items bought elsewhere |
| 7 | Storage fee for aged inventory (Phase 2) | after 90 days | — | Encourages price drops |
| 8 | Wallet float | — | — | Only via licensed partner; see risk R4 |

### Unit economics (illustrative, per sold item, EGP)

Assumptions to validate in pilot: average item price 1,200 EGP, sell-through 60% of accepted items, inspection+photo labour ≈ 25 min/item.

| Line | Amount |
|---|---|
| Buyer fee 5% | 60 |
| Seller commission 10% | 120 |
| Delivery margin (75 fee − ~50 courier) | 25 |
| Membership allocation (250 EGP / ~5 items sold per seller-month) | 50 |
| **Revenue per sold item** | **≈ 255** |
| Payment processing (~2.75% + fixed, on ~1,335 total) | −40 |
| Inspection + photography labour (per item processed, ÷ 0.6 sell-through) | −70 |
| Packaging | −15 |
| **Contribution per sold item** | **≈ 130** |

Without the seller commission, contribution per item drops to ≈ 10 EGP — **the 5% buyer fee alone does not cover authentication labour**. That is why the build ships with a configurable seller commission (default 10%).

## 4. Operational workflow (end to end)

```
Seller signs up ─► pays membership ─► submits item (SUB-XXXX)
       │
       ▼
Warehouse intake: scan SUB code → product record (CO-XXXX) → bin location
       │
       ▼
Authentication (brand specialist) ── counterfeit ─► reject + return + fraud flag
       │ authentic (≥80% confidence)          inconclusive ─► second authenticator (P1)
       ▼
Quality inspection: score 0–5, grade, material, fit, colour, mm measurements,
defects, recommended price ── score < 2.0 ─► reject + return
       │
       ▼
Photography: ≥ 3 studio photos + defect close-ups
       │
       ▼
Seller review of assessment ── reject ─► return task
       │ accept (fixed or auction 7/14/21/28 days)
       ▼
Live on marketplace ─► sold ─► packed ─► dispatched (OTP) ─► delivered
       │
       ▼
72 h buyer protection ─► escrow released to seller wallet ─► payout (KYC)
```

Each arrow is one SQL function (see `docs/04-api.md`), each queue is a `staff_tasks` type.

## 5. Marketplace process flow

- **Discovery:** home → categories → search (full-text + prefix) → filters (category, brand, tier, size, condition, min quality, price, listing type) → product page.
- **Trust surfaces on the product page:** authenticity verdict + confidence + methods, quality stars, condition summary, flaws list, mm/cm measurement table, item history timeline, seller card (verified, sales count).
- **Purchase:** Buy now / add to bag → checkout reserves items for 15 min (row locks prevent double-selling) → pay by card/mobile wallet (Paymob) or Checked Out wallet.
- **Auctions:** proxy bidding, wallet holds, anti-sniping; winner charged automatically.

## 6. Logistics workflow

| Stage | Owner | System state |
|---|---|---|
| Seller drop-off at studio / courier pickup | Warehouse | `item_submissions.status = submitted/awaiting_dropoff` |
| Intake & binning (`WH1-A-01`) | Warehouse | `inventory_movements: intake` |
| Studio move for photography | Photographer | `inventory_movements: photo_studio` |
| Sold → pick from bin, check against condition report, pack | Warehouse | `orders.status = preparing` |
| Dispatch; 4-digit OTP sent to buyer | Courier | `shipments.status = out_for_delivery` |
| Hand-off only against OTP (hashed with bcrypt) | Courier | `delivered`, return window starts |
| Failed attempt → re-queued (P1) | Courier | `shipments.status = failed` |
| Return to seller (rejected items) | Warehouse | `packing` task without order |

Zones at launch (seed data): **Cairo 75 EGP, Sheikh Zayed 60 EGP, 6th of October 60 EGP**, ETA 24–48h. Start with an in-house rider team (2–3 motorbikes) for control of the OTP hand-off; overflow to a 3PL (Bosta, Mylerz, Aramex) via the same `shipments` table.

## 7. Authentication team workflow

1. **Claim next** from the authentication queue (priority: luxury brands with `requires_expert_auth` first; `FOR UPDATE SKIP LOCKED` means two authenticators never get the same item).
2. Review seller description, seller photos and receipt (signed URLs, 10-minute expiry).
3. Physical checks, ticking methods: tags, stitching, labels, serial/date code, hardware, materials, UV light, smell, packaging, receipt, third-party.
4. Verdict:
   - **Authentic** requires brand verified + confidence ≥ 80 (enforced in SQL).
   - **Inconclusive** re-queues with priority 1 for a second authenticator.
   - **Counterfeit** rejects the submission, withdraws the product, notifies the seller and creates a fraud flag (severity escalates to *critical* at 2+ prior counterfeits).
5. Luxury SLA: second opinion recorded in `authentication_reports.second_opinion_by` (Phase 2: enforce two signatures for `tier = luxury`).
6. KPIs: items/hour, re-open rate, post-sale authenticity complaints (target 0), inconclusive rate.

## 8. Customer support workflow

- Channels: in-app tickets (MVP), WhatsApp Business (Phase 2), phone for urgent payment issues.
- Ticket categories: order, delivery, payment, refund, authentication, auction, account, seller, other.
- **SLA by priority** (set by trigger): urgent 2h, high 8h, normal 24h, low 72h. Payment/refund tickets are auto-high.
- Staff view sorts by priority then SLA; breached SLAs highlighted; internal notes are hidden from customers by RLS.
- **Disputes:** an open ticket on an order **blocks escrow release** (`complete_due_orders` skips it) until resolved.
- Refund tools: partial (from item subtotal) or full (cancels order, returns item to inventory), to wallet (instant) or original method (gateway API, falls back to wallet if the gateway refuses).
- CSAT field on tickets; weekly review of top categories.

## 9. Risk analysis

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Authentication error (fake sold as authentic) | Med | Very high | Confidence threshold, second opinion for luxury, full refund guarantee, authenticator KPIs, insurance reserve |
| R2 | Counterfeit sellers probing the system | High | Med | Membership fee as friction, counterfeit fraud flags, account suspension, KYC before payout |
| R3 | Payment gateway: Stripe does not onboard Egyptian entities | Certain | High | Gateway-agnostic `PaymentProvider`; Paymob in production; Stripe only if a foreign entity exists |
| R4 | Holding customer funds (wallet/escrow) may need CBE e-money licensing | Med | High | Legal opinion before launch; hold funds with a licensed PSP/bank partner; wallets restricted to on-platform use + refunds; no P2P transfers |
| R5 | EGP devaluation vs $5 membership | High | Low | Price stored in EGP; `usd_egp_rate` setting; review quarterly |
| R6 | Warehouse theft / damage / loss | Low | High | Bin-level inventory movements, CCTV, insurance, custody audit log |
| R7 | Shill bidding / bid manipulation | Med | Med | Seller cannot bid; device/IP fingerprint match → fraud flag; velocity limit; admin cancel |
| R8 | Courier fraud / no-show | Med | Med | Prepaid only, OTP hand-off, proof photo, failed-attempt workflow |
| R9 | Low sell-through → aged inventory | Med | Med | Aged-inventory dashboard, price-drop suggestions, auction conversion, storage fee |
| R10 | Data breach (IDs, addresses) | Low | Very high | RLS everywhere, private buckets, least-privilege roles, audit logs, Egypt PDPL (Law 151/2020) compliance |
| R11 | Chargebacks | Med | Med | 3-D Secure via gateway, delivery OTP evidence, fraud flags on chargeback |
| R12 | Key-person dependency (single authenticator) | High early | High | Train 2+ per category; documented checklists per brand |

## 10. Scalability plan (business)

| Stage | Volume | Team | Infra |
|---|---|---|---|
| Pilot (M0–3) | 300 items/mo | 1 authenticator, 1 inspector/photographer, 1 warehouse, 2 riders, 1 support | Supabase Pro + Vercel Pro |
| Growth (M4–12) | 2,000 items/mo | category specialists, 2 studios, 5 riders + 3PL | Read replica, image CDN, queue workers |
| Scale (Y2) | 10,000+ items/mo | 2nd warehouse (New Cairo), Alexandria launch | Dedicated Postgres compute, partitioned ledger/events, search service |

Technical scalability is detailed in `docs/02-architecture.md` §6.
