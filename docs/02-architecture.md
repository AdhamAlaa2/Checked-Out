# 02 — System Architecture, Stack & Folder Structure

## 1. Architecture diagram

```mermaid
flowchart LR
  subgraph Clients
    B[Buyer web / mobile web]
    S[Seller studio]
    ST[Staff tools<br/>tablet in studio]
    A[Admin control room]
  end

  subgraph Vercel["Vercel (Next.js 16, Node runtime)"]
    PX[proxy.ts<br/>session refresh · route guard · security headers]
    RSC[Server Components<br/>pages & layouts]
    SA[Server Actions<br/>zod validation · role checks]
    WH[/api/webhooks/payments/:provider/]
    CR[/api/cron/]
    PAY[lib/payments<br/>PaymentProvider interface]
  end

  subgraph Supabase
    AUTH[Supabase Auth<br/>email+password · OAuth · phone OTP]
    PG[(PostgreSQL 17<br/>RLS · SECURITY DEFINER workflows<br/>double-entry ledger · auction engine)]
    RT[Realtime<br/>auctions · notifications]
    STO[Storage<br/>product-images public · submissions/kyc/support private]
    CRON[pg_cron<br/>run_scheduled_jobs every minute]
  end

  PM[Paymob<br/>cards · Meeza · wallets · Fawry]

  B & S & ST & A --> PX --> RSC
  RSC --> SA
  SA -->|user JWT, RLS applies| PG
  RSC -->|user JWT| PG
  SA --> PAY --> PM
  PM -->|HMAC-signed webhook| WH -->|service role| PG
  CR -->|service role| PG
  CRON --> PG
  B -.->|websocket| RT
  S & ST -.->|direct upload, RLS| STO
  PX --> AUTH
```

### Request flows

- **Reads:** Server Component → Supabase client *as the user* → RLS filters rows. No API layer to keep in sync.
- **Writes that move money or state:** Server Action (zod) → `supabase.rpc(fn)` → `SECURITY DEFINER` PL/pgSQL function that re-checks the caller's role, locks rows, and writes atomically. Clients cannot `UPDATE` status or balance columns (column privileges + no policies).
- **Gateway events:** Paymob → webhook route → signature verification → idempotent inbox (`payment_webhook_events`) → purpose-specific SQL function using the service role.
- **Time-based work:** pg_cron calls `run_scheduled_jobs()` every minute (settle auctions, expire checkouts, release escrow, expire subscriptions); `/api/cron` is the fallback.

## 2. Stack evaluation

| Layer | Chosen | Alternatives considered | Why |
|---|---|---|---|
| Frontend | **Next.js 16 App Router, React 19, TypeScript** | Remix, SvelteKit, Nuxt | Server Components + Server Actions remove a separate API; large ecosystem; Vercel-native |
| UI | **Tailwind CSS v4 + shadcn/ui (Base UI)** | MUI, Chakra | Owned source components, tiny runtime, premium minimal look is easy |
| Backend | **Next.js server (Node)** + **Postgres functions** | NestJS/Express service | Business invariants live next to the data (atomic, testable in SQL); no extra service to host at MVP |
| DB | **PostgreSQL (Supabase)** | MySQL/PlanetScale, MongoDB | Relational money + inventory, RLS, row locks, pg_cron, full-text |
| Auth | **Supabase Auth** | Clerk, Auth.js | Same JWT drives RLS; free tier generous; phone OTP (Twilio/MessageBird) for Egypt |
| Storage | **Supabase Storage** | S3 + CloudFront, Cloudinary | RLS on objects; CDN; image transforms on Pro |
| Payments | **Paymob behind a Stripe-style interface** | Stripe, Fawry, Kashier, Geidea, Accept | **Stripe does not onboard Egyptian merchants**; Paymob covers cards, Meeza, mobile wallets, Fawry, ValU. Interface keeps Stripe drop-in if a foreign entity is used |
| Realtime | Supabase Realtime | Pusher, Ably | Included; row-level change feed on `auctions` |
| Hosting | **Vercel + Supabase** | Railway, Fly.io, AWS | Zero-ops, preview deploys; move DB compute up as needed |
| Jobs | **pg_cron** (+ Vercel Cron fallback) | Inngest, Trigger.dev, BullMQ | Jobs are SQL functions already; no extra infra |
| Search | Postgres `tsvector` + `pg_trgm` | Algolia, Meilisearch, Typesense | Enough to ~100k SKUs; swap later |

**Cost-first alternative:** self-host Supabase on a Hetzner/OVH VPS (~€20/mo) + Coolify for Next.js — cheaper at scale but adds ops burden; not recommended before product-market fit.

## 3. Key design decisions

1. **Integers for money** (piasters, `bigint`), **integers for measurements** (mm). No floats anywhere in money paths.
2. **Double-entry ledger** (`transactions` + append-only `ledger_entries`, sum-to-zero constraint trigger). Wallet balances are a cached projection with `CHECK (>= 0)` → overdraft is impossible even under concurrency.
3. **Wallet holds for auctions, not card authorisations** — card auths expire in ~7 days; auctions run up to 28 days.
4. **Idempotency everywhere:** `payments.idempotency_key`, `transactions.idempotency_key`, `payment_webhook_events (provider, event_id)`.
5. **One live order per product** (partial unique index) + `FOR UPDATE` row locks in id order → no double-selling, no deadlocks.
6. **All state transitions are SQL functions** with role checks — the UI can be rewritten without weakening invariants.

## 4. Project folder structure

```
.
├── docs/                         # this specification (+ screenshots from the E2E run)
├── scripts/verify-db.sh          # migrations + end-to-end SQL test on vanilla Postgres
├── supabase/
│   ├── config.toml               # local stack (`npx supabase start`)
│   ├── migrations/               # 12 ordered migrations (schema → workflows → RLS → cron → reporting)
│   ├── seed.sql                  # zones, plan, brands, categories + measurement templates, bins
│   └── tests/                    # Supabase stubs + 10_end_to_end.sql
├── src/
│   ├── proxy.ts                  # Next 16 proxy (ex-middleware): session, guard, headers, device id
│   ├── app/
│   │   ├── page.tsx              # landing
│   │   ├── (auth)/               # login, signup (Buyer/Seller/Both), forgot-password, actions
│   │   ├── auth/callback/        # code exchange
│   │   ├── onboarding/           # role choice after sign-up
│   │   ├── shop/  products/[slug]/  auctions/  cart/  checkout/  sell/
│   │   ├── pay/[paymentId]/      # test gateway (mock provider only)
│   │   ├── account/              # buyer dashboard
│   │   ├── seller/               # seller studio
│   │   ├── staff/                # role-scoped internal tools
│   │   ├── admin/                # control room
│   │   └── api/{webhooks/payments/[provider],cron,health}/
│   ├── components/
│   │   ├── ui/                   # shadcn/ui primitives (+ native-select, link-button)
│   │   ├── layout/               # header, footer, dashboard shell/nav
│   │   ├── marketplace/          # product card, gallery, bid panel, badges, countdown
│   │   ├── forms/                # ActionForm, uploader, address/reply forms
│   │   └── staff/                # task queue, inspection context
│   ├── hooks/use-now.ts          # shared ticking clock (useSyncExternalStore)
│   └── lib/
│       ├── supabase/             # server, browser, admin (service role), proxy clients
│       ├── payments/             # types, mock, paymob, startPayment, process-event
│       ├── actions/              # server actions: shop, checkout, account, seller, staff, admin
│       ├── auth.ts  queries.ts  money.ts  labels.ts  types.ts  env.ts  time.ts
└── .env.example
```

## 5. Environments

| Env | DB | Payments | Notes |
|---|---|---|---|
| local | `supabase start` (Docker) | `mock` | `npm run dev`; test gateway at `/pay/:id` |
| preview | Supabase branch | Paymob **test** keys | Vercel preview per PR |
| production | Supabase Pro (eu-central-1 Frankfurt — closest region to Cairo) | Paymob live | `ALLOW_MOCK_PAYMENTS` unset → mock is refused |

## 6. Technical scalability plan

| Bottleneck | Trigger | Action |
|---|---|---|
| DB CPU | p95 query > 100 ms or CPU > 60% | Upgrade Supabase compute; add read replica for storefront reads |
| Storefront reads | > 50 req/s | Cache category/listing pages with `revalidateTag` on product change; CDN for images |
| Search quality | > 100k SKUs or typo tolerance needed | Meilisearch/Typesense fed by a trigger → queue |
| Ledger/events growth | > 50M rows | Range-partition `ledger_entries`, `product_events`, `audit_logs`, `risk_events` by month |
| Auction hot rows | > 20 bids/s on one lot | Already serialised by `FOR UPDATE` on the auction row — acceptable; add per-auction rate limit in edge |
| Cron | settlement > 60 s | Batch limit 200/auction run already; shard by `ends_at` window |
| Realtime fan-out | > 10k concurrent watchers | Broadcast channel per auction instead of postgres_changes |
| Images | storage egress | Supabase image transforms / Cloudflare Images, AVIF |
