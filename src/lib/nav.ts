/** Primary navigation, shared by the desktop header (client) and mobile menu (server). Labels come from t.nav[key]. */
export const MAIN_LINKS = [
  { href: "/shop?sort=newest", key: "newIn", match: { path: "/shop", param: ["sort", "newest"] } },
  { href: "/shop?category=men", key: "men", match: { path: "/shop", param: ["category", "men"] } },
  { href: "/shop?category=women", key: "women", match: { path: "/shop", param: ["category", "women"] } },
  { href: "/shop?category=shoes", key: "shoes", match: { path: "/shop", param: ["category", "shoes"] } },
  { href: "/auctions", key: "auctions", match: { path: "/auctions" } },
] as const;

/** Where "Sell an item" goes: straight to the submit form for members, otherwise the selling explainer. */
export const sellHrefFor = (session: { hasActiveSubscription: boolean } | null | undefined) =>
  session?.hasActiveSubscription ? "/seller/submit" : "/sell";
