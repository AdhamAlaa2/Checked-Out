# 11 — Roadmap, MVP, Phases & Costs

## 1. Development roadmap

| Weeks | Milestone | Status in this repo |
|---|---|---|
| 1–2 | Schema, RLS, ledger, workflows, auction engine, SQL tests | ✅ done |
| 2–3 | Auth, landing, shop, product page, cart/checkout, mock payments | ✅ done |
| 3–4 | Seller studio (membership, submit, tracker, decision, payouts) | ✅ done |
| 4–5 | Staff tools (intake → auth → quality → photo → pack → deliver → support) | ✅ done |
| 5–6 | Admin control room, finance views, fraud queue | ✅ done |
| 6–7 | **Paymob sandbox integration & certification**, SMS OTP (phone + delivery code), transactional email | ⏳ next |
| 7 | Legal pages (terms, privacy, authenticity guarantee, returns), cookie consent, Arabic copy | ⏳ |
| 8 | Staff MFA, edge rate limiting, Sentry, uptime monitoring, backups/PITR | ⏳ |
| 8 | Pilot with 30 invited sellers, 300 items; UAT on tablets in the studio | ⏳ |
| 9 | Public launch (Cairo, Sheikh Zayed, October) | ⏳ |

## 2. MVP plan (what ships at launch)

In: everything marked ✅ above + Paymob live + SMS OTP + legal pages.
Out (deferred): native apps, Arabic RTL UI, AI features, 3PL API integration, promo codes UI (schema supports `discount`), seller price-change requests, reviews UI (table exists), push notifications.

MVP success metrics (first 90 days): 300 sellers, 2,000 items inspected, 60% sell-through within 30 days, < 0.5% authenticity complaints, NPS ≥ 50, delivery ≤ 48 h for 95% of orders.

## 3. Phase 2 (months 3–6)

- Arabic + RTL, bilingual listings
- Native apps (Expo/React Native) on the same PostgREST/RPC API; push notifications
- WhatsApp Business notifications & support
- AI: descriptions, pricing, image QC, search assistant (docs/10)
- Promotions/coupons, referral credits (to wallet)
- Seller price drops & relisting controls; aged-inventory nudges
- Offers ("make an offer" on fixed-price items)
- 3PL API (Bosta/Mylerz) for overflow deliveries; more zones (New Cairo, Maadi, Heliopolis breakdown; Alexandria)
- Standalone paid authentication certificate service
- Luxury double-signature authentication enforcement
- Self-serve wallet refund to original top-up card

## 4. Phase 3 (months 6–18)

- Second warehouse/studio; Alexandria and Delta launch
- AI size matching + authentication assist
- Installments (ValU, Souhoola, Sympl) for luxury
- Seller tiers (power sellers: lower commission, pickup priority)
- B2B consignment for boutiques and brand outlets
- Live-stream drops / timed releases
- Search service (Meilisearch), partitioned ledger/events, read replicas
- GCC expansion evaluation (Saudi/UAE) — multi-currency ledger already supported via `currency` column

## 5. Cost estimates (build)

This repository covers the core build. Remaining work to production with a small team (Egypt market rates; broad estimates — obtain quotes):

| Item | Estimate |
|---|---|
| 1 senior full-stack engineer × 3 months (hardening, Paymob, SMS, legal pages, QA) | 180,000 – 300,000 EGP |
| Part-time designer (brand, photography guidelines, Arabic UI) | 40,000 – 80,000 EGP |
| Legal (terms, PDPL, CBE opinion on wallet/escrow, company setup) | 60,000 – 150,000 EGP |
| Studio fit-out (lighting, backdrop, mannequins, camera, tablets, UV lamp, scales) | 120,000 – 250,000 EGP |
| Branding, packaging stock | 40,000 – 100,000 EGP |
| **Total one-off** | **≈ 440,000 – 880,000 EGP** |

## 6. Monthly operating costs

### Software / infrastructure (USD, list prices at time of writing — verify)

| Service | Plan | Monthly |
|---|---|---|
| Supabase | Pro (8 GB DB, 100 GB storage, daily backups) + small compute add-on | $25 – $60 |
| Vercel | Pro, 1–2 seats | $20 – $40 |
| Domain + email (Google Workspace, 5 users) | | $35 |
| SMS OTP (Egypt, ~3k messages) | Twilio / local aggregator | $60 – $150 |
| Error monitoring (Sentry Team) | | $26 |
| Transactional email (Resend) | | $0 – $20 |
| AI features (Phase 2) | Claude API, usage-based | $50 – $300 |
| **Software total** | | **≈ $170 – $630** |

Payment processing is variable (≈ 2.5–3% of processed value, negotiable).

### People & premises (EGP, pilot scale)

| Role | Headcount | Monthly |
|---|---|---|
| Authenticator (brand specialist) | 1–2 | 25,000 – 60,000 |
| Quality inspector / photographer | 1–2 | 15,000 – 35,000 |
| Warehouse & packing | 1 | 9,000 – 12,000 |
| Riders (own motorbikes, fuel allowance) | 2 | 20,000 – 28,000 |
| Customer support | 1 | 10,000 – 14,000 |
| Studio / warehouse rent (Sheikh Zayed / October, ~120 m²) | | 25,000 – 45,000 |
| Packaging, utilities, insurance | | 10,000 – 20,000 |
| **Operations total** | | **≈ 114,000 – 214,000 EGP** |

Break-even at ≈ 130 EGP contribution per sold item (docs/01 §3): roughly **900 – 1,650 sold items/month**. The seller commission is what makes this achievable; without it, break-even is out of reach at 5% buyer fee alone.
