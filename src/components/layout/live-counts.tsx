"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Counts = { cart: number; unread: number };
const LiveCountsContext = createContext<Counts | null>(null);

async function fetchCounts(userId: string) {
  const supabase = createClient();
  const [c, n] = await Promise.all([
    supabase
      .from("cart_items")
      .select("product_id, product:products!inner(status)", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("product.status", ["listed", "reserved"]),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
  ]);
  return { cart: c.count, unread: n.count };
}

/**
 * Bag and notification counts for the header and the phone tab bar. The site
 * layout is not re-rendered on client navigation, so they refresh here: on every
 * page change, when the tab regains focus, and live when a notification arrives.
 */
export function LiveCountsProvider({ userId, initialCart, initialUnread, children }: { userId: string | null; initialCart: number; initialUnread: number; children: React.ReactNode }) {
  const pathname = usePathname();
  const [cart, setCart] = useState(initialCart);
  const [unread, setUnread] = useState(initialUnread);

  const refresh = useCallback(() => {
    if (!userId) return;
    void fetchCounts(userId).then(({ cart: c, unread: n }) => {
      if (c !== null) setCart(c);
      if (n !== null) setUnread(n);
    });
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [pathname, refresh]);

  useEffect(() => {
    if (!userId) return;
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => refresh())
      .subscribe();
    return () => {
      window.removeEventListener("focus", onFocus);
      supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  // Opening the notifications page marks everything read.
  const shownUnread = pathname === "/account/notifications" ? 0 : unread;
  return <LiveCountsContext.Provider value={{ cart, unread: shownUnread }}>{children}</LiveCountsContext.Provider>;
}

export const useLiveCounts = () => useContext(LiveCountsContext);
