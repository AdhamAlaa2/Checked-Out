# 05 — UX/UI Specification

Style brief: **premium modern fashion marketplace** — StockX's trust data, GOAT's authentication confidence, Zara's editorial restraint, Apple's clarity. Neutral ivory canvas, ink typography, product photography does the colour.

Screenshots of the current site are in [`docs/screenshots/`](screenshots).

## 1. Sitemap

```
/                                  Landing
├── /shop                          Search + filters (?q, category, brand, tier, size, condition, minQuality, minPrice, maxPrice, type, sort, page)
├── /products/[slug]               Product details (fixed price or live auction)
├── /auctions                      Auction center (ending soon / newly listed)
│   └── /auctions/[id]             → redirects to product
├── /sell                          How selling works
├── /cart  /checkout               Bag, checkout
├── /pay/[paymentId]               Test gateway (dev only)
├── /login  /signup  /forgot-password  /onboarding
├── /account                       Buyer dashboard
│   ├── orders, orders/[id]        Timeline, totals, tracking, report a problem
│   ├── bids                       My bids (leading/outbid, countdown)
│   ├── wishlist  wallet  notifications  addresses  profile
│   └── support, support/[id]
├── /seller                        Seller studio
│   ├── subscription  submit  submissions, submissions/[id]  (track + decide)
│   └── listings  auctions  sales  payouts
├── /staff                         Role-scoped internal tools
│   ├── intake  authentication/[productId]  quality/[productId]  photography/[productId]
│   └── warehouse  delivery  support/[id]
└── /admin                         Control room
    └── users  submissions  auctions  orders/[id]  refunds  payouts  finance  fraud  staff  inventory  settings
```

## 2. User journeys

**J1 — First purchase (buyer, mobile):** Instagram ad → product page → sees "Authenticity verified 95%", 4.5★, chest 570 mm → *Buy now* → sign up (3 fields + phone) → add Sheikh Zayed address → pay by card (Paymob) → order timeline → OTP SMS → delivered → 72 h protection → rates seller.

**J2 — Seller onboarding:** `/sell` → *Become a seller* → sign up with intent **Sell** → membership (card or wallet) → submit item (title, category, brand, size, story, photos, receipt, drop-off/pickup) → reference `SUB-XXXX` → tracker shows 7 steps → notification "Assessment ready" → reviews authentication, grade, mm measurements, flaws, photos, recommended price → *Accept* (fixed or auction) → sale → funds after 72 h → payout via InstaPay.

**J3 — Auction:** Auction center → lot → enters **maximum** bid → sees "You're the highest bidder" (hold shown in wallet) → outbid notification → funds released instantly → raises max → in final 5 min a bid extends the clock → wins → order already paid, delivery follows.

**J4 — Staff item day:** Warehouse scans `SUB-` → Authenticator *Claim next* → checks + verdict → Inspector: grade, measure (template fields required), defects, price → Photographer uploads ≥3 photos → seller notified.

**J5 — Dispute:** Buyer opens ticket from order → support replies (internal notes for team) → finance issues partial refund to wallet → escrow release blocked until resolved.

## 3. Wireframes (key screens)

Product details — desktop
```
┌────────────────────────────────────────────────────────────────────┐
│ CHECKED OUT   Shop Auctions Bags Luxury Sell   [search…]   ♡ 🔔 👜 👤 │
├────────────────────────────────────────────────────────────────────┤
│ Shop / Men T-Shirts / Nike                                          │
│ ┌─┐ ┌─────────────────────────┐   NIKE                               │
│ │▣│ │                         │   Nike Oversized Logo Tee            │
│ │▢│ │        PHOTO            │   [✓ Authenticity verified] ★★★★½ 4.5│
│ │▢│ │        4:5              │   EGP 800                            │
│ │▢│ │                         │   +5% protection & delivery at chkout│
│ └─┘ └─────────────────────────┘   [   Buy now   ] [  Add to bag  ]   │
│                                   ♡ Save to wishlist                 │
│                                   ┌ Size L │ Fit Oversized │ 100% Cotton ┐
│                                   └ Colour │ Category      │ SKU         ┘
│                                   🚚 Ships in 24–48h · 72h protection │
├──────────────────────────────┬─────────────────────────────────────┤
│ 📏 Exact measurements         │ 🛡 Authentication report             │
│ Chest (pit to pit)  570 mm 57cm│ Authentic          Confidence 95%   │
│ Length              740 mm 74cm│ ████████████████████░               │
│ …                             │ ✓ Brand verified · Checked: tags…   │
├──────────────────────────────┼─────────────────────────────────────┤
│ Condition report ★★★★½        │ ⏱ Item history                       │
│ Flaws (1)  Hem — tiny pull [Minor]│ • Received • Authenticated • Listed│
│                               │ (S) Sara · 12 sales · since 2026    │
└──────────────────────────────┴─────────────────────────────────────┘
```

Product details — mobile (auction)
```
┌──────────────────────────┐
│ ☰ CHECKED OUT   🔍 🔔 👜 👤│
│ ┌──────────────────────┐ │
│ │       PHOTO 4:5      │ │
│ └──────────────────────┘ │
│ ▣ ▢ ▢ ▢  (thumb strip)   │
│ JORDAN                   │
│ Air Jordan 1 Retro High  │
│ ✓ Verified ★★★★ 4.0      │
│ ┌──────────────────────┐ │
│ │Current bid  Ends in  │ │
│ │EGP 4,200  6d 23:59:52│ │
│ │[ Your maximum bid  ] │ │
│ │[     Place bid     ] │ │
│ │ⓘ held while leading… │ │
│ └──────────────────────┘ │
│ Measurements · Auth · …  │
└──────────────────────────┘
```

Seller assessment decision
```
┌ Our assessment ───────────────┐ ┌ Photos 3×2 ──────────────┐
│ 🛡 Authentic (95%)             │ │ ▢ ▢ ▢                     │
│ Quality ★★★★½  Excellent       │ │ ▢ ▢ ▢                     │
│ Material 100% Cotton  Oversized│ ├──────────────────────────┤
│ Chest 570 · Length 740 mm      │ │ Recommended price         │
│ • Hem: tiny pull (minor)       │ │ EGP 800  "comparable…"    │
└───────────────────────────────┘ └──────────────────────────┘
┏ Your decision ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ (•) Fixed price EGP 800     ( ) Auction 1–4 weeks          ┃
┃ [duration ▾] [start bid] [reserve]    [ Accept & go live ] ┃
┃ Reject assessment & return my item                          ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
```

Dashboards share one shell: left sidebar (≥1024px) / horizontal pill nav (mobile), `PageHeader` with actions, `StatCard` rows, tables that scroll horizontally inside their card.

## 4. Design system

Implemented as CSS variables in `src/app/globals.css` (Tailwind v4 `@theme`) + shadcn/ui components.

### Colour palette (OKLCH)

| Token | Light | Use |
|---|---|---|
| `--background` | `oklch(0.985 0.004 85)` ivory | Canvas |
| `--foreground` / `--primary` | `oklch(0.17 0.005 60)` ink | Text, primary buttons |
| `--muted` / `--secondary` | `oklch(0.955 0.006 85)` | Panels, image placeholders |
| `--muted-foreground` | `oklch(0.5 0.01 60)` | Secondary text |
| `--border` | `oklch(0.91 0.006 85)` | Hairlines |
| `--success` | `oklch(0.52 0.11 165)` verification green | Authenticity, positive money |
| `--gold` | `oklch(0.68 0.09 75)` | Auctions, luxury, "action needed" |
| `--destructive` | `oklch(0.577 0.215 27.3)` | Errors, outbid urgency |

Dark mode tokens are defined under `.dark`. Colour is never the only signal: badges carry text, stars carry the numeric score.

### Typography

- Family: **Geist Sans** (UI) / Geist Mono (SKUs, codes). Arabic (Phase 2): **IBM Plex Sans Arabic** with `dir="rtl"`.
- Scale: display 60/48/36 (semibold, tight tracking −0.02em, `text-balance`), H1 30, H2 24/18, body 14–16, caption 12, overline 12 uppercase `tracking-[0.2em]`.
- Brand name above product title: overline style. Prices and measurements: `tabular-nums`.
- Wordmark: "CHECKED" semibold + "OUT" light, letter-spacing 0.18em.

### Components

Button (default/outline/ghost/destructive, sizes xs–lg, 48px tall for primary purchase CTAs), Input, NativeSelect, Textarea, Badge/StatusBadge (tone map in `lib/labels.ts`), Card, Sheet (mobile nav), Tabs, Table, Toast (sonner), ProductCard (4:5 image, verified chip, auction chip, sold overlay), QualityStars, AuthenticityBadge, Countdown (shared clock), BidPanel, FileUploader, EmptyState, StatCard.

### Spacing, radius, motion

4px grid; container max 1280px with 16/24/32px gutters; radius 12px (cards 16–24px); image hover scale 1.03 over 500ms; no motion for essential info.

## 5. Responsive rules

- **Mobile-first**: product grid 2 → 3 (sm) → 4 (lg) columns; filters collapse into a `<details>` drawer on mobile; buy/bid box directly under the gallery; dashboards switch sidebar → horizontal pill nav.
- Minimum tap target 36–48px; primary CTAs full-width on mobile.
- Verified: no horizontal overflow at 375px on public pages and dashboards (automated check in the E2E run).
- Desktop: sticky summary sidebars (cart, checkout, order), two-column product page, tables with horizontal scroll inside their container.

## 6. Accessibility

Skip link, landmarks, `aria-current` in nav, labelled inputs, `role=alert` for errors, alt text, focus rings (`ring-3`), colour contrast AA on tokens, keyboard-operable galleries (tab list), `aria-label` on icon buttons, reduced reliance on colour.
