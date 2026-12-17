# Checked Out

Pre-owned fashion marketplace for Egypt (Cairo · Sheikh Zayed · 6th of October).
Sellers don't list items themselves. They send them to us, and our team checks the condition, grades it,
measures it in millimetres, photographs it and prices it. Buyers pay item + delivery + 5% fee, and can buy at a
fixed price or in 1–4 week proxy-bid auctions.

How buyers can trust an item:

- **Condition grade** from our own team, flaws photographed.
- **Proof label** for the papers that came with it: Receipt + tags, Bought abroad (receipt + flight ticket),
  or Original tags. Anything that looks fake is turned away.
- **Money back** if it isn't as described (72 hours after delivery). Sellers are paid after that.
- **Seller rating** out of 5, earned from our checks: clean sales raise it, fakes and wrong descriptions lower it.
- **Gift-ready** items with gift wrap, a note and a gift receipt with no price.
- Items stay on sale for **90 days**; unsold items go back to the seller.

The site works in English and Arabic.

**Stack:** Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind v4 · shadcn/ui · Supabase
(Postgres 17, Auth, Storage, Realtime, pg_cron) · Paymob behind a gateway-agnostic interface · Vercel.

📄 Full specification: [`docs/`](docs/README.md)

## Screenshots

| Home | Product |
|---|---|
| ![Home](docs/screenshots/01-home.png) | ![Product](docs/screenshots/03-product.png) |
| **Our promise** | **Phone** |
| ![Our promise](docs/screenshots/04-promise.png) | ![Phone home](docs/screenshots/20-mobile-home.png) |

More in [`docs/screenshots/`](docs/screenshots).

## Run locally

Requirements: Node 20+, Docker.

```bash
npm install
npm run db:start            # local Supabase; prints API URL + keys
cp .env.example .env.local  # paste the anon + service keys; keep PAYMENTS_PROVIDER=mock
npm run dev                 # http://localhost:3000
```

Migrations and seed data (delivery zones, $5 plan, brands, categories with measurement templates, bins) apply
automatically. `npm run db:reset` re-applies them.

**Create staff/admin users:** sign up normally, then in SQL:

```sql
insert into user_roles (user_id, role)
select id, r::app_role from profiles, unnest(array['admin','warehouse','authenticator',
  'quality_inspector','photographer','delivery','support','finance']) r
where email = 'you@example.com';
```

**Test payments:** with `PAYMENTS_PROVIDER=mock`, card payments redirect to `/pay/<id>` where you approve or decline;
the page sends an HMAC-signed event through the real webhook processor.

**Background jobs** (auction settlement, checkout expiry, escrow release, subscription expiry) run every minute via
pg_cron. Manually: `curl -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/cron`.

## Checks

```bash
npm run lint && npm run typecheck && npm run build
PGHOST=localhost PGUSER=postgres npm run db:verify   # migrations + end-to-end SQL test on plain Postgres
```

The SQL test walks the full lifecycle (subscription → submission → inspection → listing → checkout → delivery →
escrow release → payout, plus a proxy-bid auction with anti-sniping and settlement, refunds, and RLS/grant
negative cases) and asserts that the ledger balances and wallet caches match.

## Production

1. Supabase project (Frankfurt region), enable pg_cron, run `supabase db push`.
2. Vercel project with the env vars from `.env.example`; `PAYMENTS_PROVIDER=paymob` + Paymob keys; webhook URL
   `https://<domain>/api/webhooks/payments/paymob`.
3. Enable email confirmation, phone OTP, and MFA for staff in Supabase Auth.
4. See `docs/11-roadmap-costs.md` for the remaining launch checklist (SMS, legal pages, rate limiting, monitoring).
