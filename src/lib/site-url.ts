import "server-only";
import { headers } from "next/headers";

/**
 * The public origin of the current request (e.g. https://checked-out.netlify.app).
 * Taken from the request itself so redirects (payments, auth links) always come
 * back to the site the visitor is on — even if NEXT_PUBLIC_SITE_URL is stale or
 * the site is reached through a custom domain. Falls back to the env var.
 */
export async function getSiteUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
    return `${proto.split(",")[0].trim()}://${host}`;
  }
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
