# 09 — Security Architecture

## 1. Authentication architecture

- **Supabase Auth** (GoTrue): email + password (≥ 10 chars, letter + digit), email confirmation in production, password reset without account enumeration, OAuth (Google/Apple) optional, **phone OTP** for Egyptian mobiles (Phase 1.5 via Twilio/MessageBird) — `profiles.phone_verified_at`.
- Sessions in httpOnly cookies via `@supabase/ssr`; `src/proxy.ts` refreshes them on every request (`getClaims()`), server code verifies with `getUser()`.
- Optimistic redirect for protected prefixes in the proxy; real checks in layouts, actions and SQL.
- Post-auth redirects only to same-origin paths (`next` param sanitised).
- MFA (TOTP) **required for staff roles** in production (Supabase MFA; enforce `aal2` in `requireRole` for staff — Phase 1.5).

## 2. Authorization architecture & RBAC

| Layer | Mechanism |
|---|---|
| UI | Nav filtered by role (cosmetic only) |
| Server | `requireSession`, `requireRole([...])`, `requireSeller` in every page/action |
| Database functions | `require_role()` inside every SECURITY DEFINER workflow; ownership checks (`seller_id = auth.uid()`, `buyer_id = auth.uid()`) |
| Row Level Security | Enabled on **every** public table; read policies per role; no client INSERT/UPDATE on money/status tables |
| Column privileges | Clients may update only presentation columns (`profiles.full_name…`, `notifications.read_at`, editable submission fields while `submitted`) |
| Function grants | Money primitives: service role only; workflow functions: `authenticated` only |
| Storage | Bucket policies: owner-folder (`<uid>/…`) for private buckets; product images writable by photographers only; KYC readable by admin/support only |

Roles: `buyer, seller, admin, authenticator, quality_inspector, photographer, warehouse, delivery, support, finance` (table `roles`, flag `is_staff`). Admin passes every role check. Admins can't remove their own admin role.

Verified by the E2E run (as a buyer, via raw PostgREST): cannot read others' profiles, cannot read platform ledger, cannot see others' max bids, cannot grant themselves admin, cannot call internal money RPCs, cannot PATCH wallet balances or KYC status.

## 3. Fraud prevention

| Signal | Source | Action |
|---|---|---|
| Counterfeit submission | authentication verdict | Flag (medium → critical on repeats), reject, return |
| Shill bidding | device cookie / IP shared with seller | High flag; admin cancels auction |
| Bid velocity | `risk_events` | 10/min hard limit |
| Payment amount mismatch | webhook vs `payments` | Critical flag, no fulfilment |
| Duplicate phone at sign-up | trigger | Phone not linked, `risk_score = 20` |
| Chargeback (Phase 2 webhook) | PSP | Freeze wallet, flag |
| Payout before identity | `request_payout` | KYC `verified` required |
| Suspension | admin | `profiles.status` + wallet `is_frozen` (no debits) |

Confirmed high/critical flags suspend the account and freeze the wallet.

## 4. Rate limiting

- DB-level: bids (10/min/user).
- Supabase Auth built-in limits on sign-in/sign-up/OTP.
- **Edge (recommended for production):** Vercel WAF rules or Upstash Ratelimit in `proxy.ts` — e.g. 60 req/min/IP on `/login`, `/signup`, `/api/*`; 20 checkouts/hour/user; webhooks exempt (signature-protected).
- Webhook body size capped at 256 KB.

## 5. Data encryption

- In transit: HTTPS everywhere, HSTS preload (`next.config.ts`), TLS to Supabase.
- At rest: Supabase Postgres/Storage AES-256 disk encryption; backups encrypted (PITR on Pro).
- Secrets: never in the repo (`.env*` ignored; `.env.example` only); service key only in server env; `server-only` import guard.
- Application-level: delivery OTP stored as bcrypt; payout destinations masked; KYC files in private bucket with short signed URLs. Phase 2: pgsodium/Vault column encryption for national-ID last4 and payout refs.

## 6. Secure payment flow

Hosted checkout (no PAN handling, SAQ-A) → server-computed amounts → idempotent payment row → signed webhook → inbox dedupe → amount check → atomic SQL booking. See `docs/08-payments.md`.

## 7. Audit logs

- `audit_logs` (append-only via trigger) captures INSERT/UPDATE/DELETE with before/after JSON on: user_roles, profiles, products, item_submissions, authentication_reports, quality_reports, orders, payments, refunds, payout_requests, wallets, seller_subscriptions, platform_settings, identity_verifications, fraud_flags.
- Semantic events (e.g. `setting_changed`) written by admin actions.
- `ledger_entries` and `audit_logs` reject UPDATE/DELETE.
- Retention: 7 years for financial records (Egyptian accounting practice — confirm with counsel).

## 8. File security

- Bucket-level MIME whitelist and size limits (10 MB images/PDF, 8 MB KYC).
- Path ownership enforced twice: storage policy (`foldername[1] = auth.uid()`) and server action (only accepts own paths, no `..`).
- Product images public; seller photos, receipts, KYC, delivery proofs, support attachments private with signed URLs (5–10 min).
- Phase 2: malware scan (ClamAV edge function) and EXIF/GPS stripping on upload.

## 9. Identity verification (KYC)

- Required before first payout (and for high-value buyers, Phase 2 threshold e.g. > 50,000 EGP/month).
- Upload national ID front/back + selfie → `identity_verifications (pending)` → admin/support review with signed URLs → approve/reject with reason → notification.
- Phase 2: automated ID OCR + face match (Valify / Onfido-style provider available in Egypt), liveness check.

## 10. Web security headers & OWASP

X-Frame-Options DENY, nosniff, strict referrer policy, permissions policy, HSTS; Server Actions have built-in CSRF protection (origin check); all input validated with zod; SQL only through parameterised PostgREST/RPC; search terms sanitised into prefix tsquery; errors mapped so constraint/relation names never leak. Phase 2: nonce-based CSP.

## 11. Compliance

Egypt **Personal Data Protection Law 151/2020** (consent, purpose limitation, data subject requests, DPO once thresholds hit), **CBE** rules on e-payments/stored value (see business risk R4), consumer protection law (clear return policy; our 72 h protection window).
