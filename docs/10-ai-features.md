# 10 — AI Features (optional, Phase 2–3)

Principle: **AI assists specialists, never replaces the authentication verdict.** Every AI output is a suggestion stored with its model/version and shown to staff for acceptance; buyers never see an unreviewed AI claim about authenticity.

Suggested models: Claude (`claude-sonnet-5-5` for most tasks, `claude-haiku-4-5-20251001` for high-volume/cheap ones, `claude-opus-5-5` for hard reasoning such as fraud case summaries), plus open-source embeddings and a small vision classifier where noted. Check current Anthropic pricing before budgeting.

Common plumbing: a `ai_suggestions` table (`entity_type, entity_id, feature, model, input_hash, output jsonb, accepted_by, accepted_at`), a Supabase Edge Function or Next.js route that calls the model server-side, and prompt/version logging for audit.

| # | Feature | Where it appears | Input | Output | Guardrails |
|---|---|---|---|---|---|
| 1 | **AI-generated descriptions** | Quality inspector form ("Draft description") | Brand, category, quality report, material, fit, colour, measurements, defects, 3 photos | 60–120 word listing copy (EN + AR), bullet highlights | Must not assert authenticity or invent materials; inspector edits and saves |
| 2 | **AI pricing recommendations** | Quality form next to "Recommended price" | Brand, category, grade, score, defects, size; our own sold history (price, days-to-sell); optional scraped retail price | Suggested price + range + rationale + expected days-to-sell | Model is a gradient-boosted regressor on our sales once ≥ 2k sales; LLM only writes the rationale |
| 3 | **AI size matching** | Product page "Fits like your…" + buyer profile | Buyer's saved reference garments (mm) or purchases; product mm measurements | "Fits you: true / roomy / snug" per dimension, confidence | Pure arithmetic on mm with category tolerance tables; no LLM needed |
| 4 | **AI image quality checking** | Photographer upload | Uploaded photo | Blur, exposure, framing, background, colour-cast score; missing required shots (label, sole, hardware) | Blocks "Finish" until minimum set passes or photographer overrides with reason |
| 5 | **AI fraud detection** | Admin fraud queue | `risk_events`, bid graph, device/IP clusters, payout destinations, counterfeit history | Risk score per user/auction + natural-language case summary | Model flags; humans confirm; explanation stored |
| 6 | **AI search assistant** | Shop search bar ("Ask") | Natural-language query ("black oversized tee under 1000, chest ≥ 560mm") | Structured filters → existing `/shop` query | Tool-use: model may only call `search_products(filters)`; results are real rows |
| 7 | Authentication assist (Phase 3) | Authenticator screen | Close-up photos of tags/stitching/serials | Similarity to reference library + "look here" hints | Never outputs a verdict; logs for training data |

## Implementation sketch — search assistant (tool use)

```ts
// src/app/api/ai/search/route.ts  (Phase 2)
const tools = [{
  name: "search_products",
  description: "Search authenticated listings",
  input_schema: { type: "object", properties: {
    q: { type: "string" }, category: { type: "string" }, brand: { type: "string" },
    size: { type: "string" }, maxPrice: { type: "number" }, minQuality: { type: "number" },
    minChestMm: { type: "integer" } } },
}];
// 1) model converts the user's sentence into search_products input
// 2) server runs listProducts(filters) (RLS applies) and returns results
// 3) model writes a 1-2 sentence summary; UI shows the real product grid
```

## Data & privacy

No KYC images, phone numbers or addresses are sent to any model. Product photos and reports only. Opt-out for sellers from training datasets.
