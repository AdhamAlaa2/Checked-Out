"use client";
import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./public-env";

let client: ReturnType<typeof createBrowserClient> | undefined;

/** Browser client (realtime subscriptions, direct storage uploads). */
export function createClient() {
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}
