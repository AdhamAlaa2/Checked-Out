# 06 — Dashboard Specifications (Admin · Staff · Seller · Buyer)

All dashboards use `DashboardShell` and are **server-rendered** with the user's JWT — RLS decides what data exists for them. Every mutating control posts to a Server Action that re-checks the role; the SQL function checks again.

## 1. Admin dashboard (`/admin`)

Access: layout allows `admin`, `finance`, `support`; nav and each page narrow further.

| Page | Roles | Data | Actions |
|---|---|---|---|
| Analytics `/admin` | admin | 30-day GMV, net revenue by stream (ledger), avg order, live listings/auctions, users/sellers, inspection backlog, awaiting-seller count, open tickets / fraud flags, daily GMV bars, submission funnel | — |
| Users & KYC `/admin/users` | admin, support | Search name/email/phone; roles, KYC, risk score, status; pending ID documents via 5-min signed URLs | Grant/revoke role (can't remove own admin), suspend/ban (freezes wallet), approve/reject KYC |
| Review pipeline `/admin/submissions` | admin | Kanban: submitted → authentication → quality → photography → awaiting seller → live / rejected; hours in stage | Jump into the staff tool for a card |
| Auctions `/admin/auctions` | admin | Price, reserve, bids/bidders, countdown, extensions, fraud-flagged rows highlighted | Cancel with reason (releases all holds) |
| Orders `/admin/orders[/id]` | admin, support, finance | Filter by status, search code; detail: items with commission/net/escrow, payments, refunds, ledger transactions | Partial/full refund to wallet or card |
| Refunds `/admin/refunds` | admin, finance, support | All refunds with fallback reasons | — |
| Payouts `/admin/payouts` | finance | Requests with seller KYC + risk | Mark paid (transfer ref) / reject (returns funds) |
| Finance `/admin/finance` | finance | Ledger account balances, customer-wallet liability, escrow, daily gateway reconciliation (difference must be 0), wallet-drift rows, webhook exceptions | — |
| Fraud `/admin/fraud` | admin | Flags with rule, severity, score, JSON details | Confirm (high/critical ⇒ suspend + freeze) / dismiss |
| Staff assignment `/admin/staff` | admin | All open tasks, age, status; staff load per person | Assign / unassign |
| Inventory `/admin/inventory` | admin | Items on hand, aged > 60 days, per-bin occupancy vs capacity | — |
| Settings `/admin/settings` | admin | `platform_settings` with help text | Edit (audit-logged) |

## 2. Staff panels (`/staff`) — role-based permissions

| Role | Nav items | Can do | Cannot do |
|---|---|---|---|
| **Warehouse** | Intake, Packing | Receive by `SUB-` code + bin; mark orders packed; see returns to sellers; dispatch | Authenticate, grade, refund |
| **Authenticator** | Authentication | Claim next; verdict with methods, confidence, serial, notes; correct brand | Grade/price, publish photos |
| **Quality Inspector** | Quality & measure | Score (0.5 steps), grade, fit, material, colour, size, template-required mm measurements (+ extras), defects, description, recommended price & rationale | Authenticate |
| **Photographer** | Photography | Upload to `product-images`, delete, see flaws to shoot, finish (≥ 3 photos) | Change reports |
| **Delivery** | Delivery | Start delivery (OTP sent to buyer), confirm with OTP, log failed attempt | See payments |
| **Customer Support** | Support (+ Users, Orders, Refunds in admin) | Queue by priority/SLA, reply, internal notes, status, refunds | Payouts, settings |
| **Finance** | (admin) Orders, Refunds, Payouts, Finance | Refunds, payouts, reconciliation | Role management |
| **Admin** | everything | everything | — |

Enforcement layers: layout nav (UX) → `requireRole()` in page and action → `require_role()` inside the SQL function → RLS on reads → storage policies on uploads.

Queue mechanics: `staff_tasks` rows are created by workflow functions; *Claim next item* runs `claim_next_task(type)` (`ORDER BY priority, created_at FOR UPDATE SKIP LOCKED`); completing the workflow step closes the task; overdue tasks (`due_at`, 48 h) show in red.

## 3. Seller dashboard (`/seller`)

| Page | Content | Actions |
|---|---|---|
| Overview | Live listings, items sold, pending escrow, wallet, lifetime earnings; banner for assessments awaiting decision / inactive membership; recent submissions | Submit item |
| Membership `/seller/subscription` | Plan ($5 → EGP), perks, status, period end | Pay by card / wallet, cancel/resume auto-renew, extend from wallet |
| Submit item `/seller/submit` | Title, category (grouped), brand or free text, size, story, hoped-for price, up to 8 photos, receipt, drop-off vs pickup address | Submit → `SUB-` reference |
| Verification `/seller/submissions[/id]` | Table of submissions; detail: 7-step tracker, rejection reason, assessment (authenticity, quality, condition, material, fit, measurements, defects, photos, recommended price vs hoped-for) | **Approve** (fixed / auction with duration, start, reserve) or **reject** |
| Listings | Price, status, views, saves, quality | — (price change via support in MVP) |
| Auctions | Start/reserve, current or winning price, bids/bidders, countdown, extensions, status | — |
| Sales | Gross, commission, net, released vs pending; per-sale table | — |
| Payouts | Available balance, paid out, KYC status; KYC upload (ID front/back/selfie to private bucket) | Request payout (InstaPay / mobile wallet / IBAN; stored masked) |

## 4. Buyer dashboard (`/account`) and buyer pages

| Page | Content |
|---|---|
| Home `/` | Hero, trust pillars, categories, "Just checked in", auction house band, sell CTA |
| Search `/shop` | Keyword search + category, brand, tier, size, condition, min quality, price range, listing type, sort, pagination; mobile filter drawer |
| Category | `/shop?category=<slug>` (parent includes children) |
| Product details | Gallery, brand/title, authenticity, quality, condition, price or live bid panel, wishlist, specs, delivery promise, measurements (mm + cm), authentication report, condition report + flaws, item history, seller card, description |
| Wishlist | Saved items grid |
| Cart `/cart` | Items with availability, subtotal + 5% fee |
| Checkout | Address pick/add (zones), payment method (card/mobile wallet via Paymob or wallet), courier note, totals |
| Orders | List + detail: timeline paid → packed → out → delivered → completed, totals, address, tracking, pay-now for pending, report a problem |
| Profile | Name, public display name, city, bio, language; roles and KYC status |
| Notifications | Unread-first feed, mark all read |
| Wallet | Available, held-for-bids, top-up, statement from ledger |
| Auction Center `/auctions` | Live lots (ending soon / new), countdowns; **My bids** `/account/bids` shows leading/outbid and your private max |
| Support | Tickets list, new ticket (optionally tied to an order), threaded conversation |
