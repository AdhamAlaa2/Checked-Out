import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "./public-env";
import { fetchWithTimeout } from "./fetch-with-timeout";

const PROTECTED_PREFIXES = ["/account", "/seller", "/staff", "/admin", "/checkout", "/onboarding", "/pay"];

/**
 * Refreshes the Supabase session cookie on every request and performs an
 * optimistic redirect for signed-out users. Real authorisation (roles) is
 * enforced in layouts, server actions and Postgres RLS.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { fetch: fetchWithTimeout },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Do not run code between createServerClient and getClaims().
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;

  if (!signedIn && PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (signedIn && (path === "/login" || path === "/signup")) {
    // getClaims() only checks the token's signature. A deleted user or a revoked
    // session still has a validly signed token, and /account (which verifies with
    // getUser()) would send them straight back here: a redirect loop. Verify first.
    const { data: verified } = await supabase.auth.getUser();
    if (verified.user) {
      const url = request.nextUrl.clone();
      url.pathname = "/account";
      url.search = "";
      return NextResponse.redirect(url);
    }
    // Dead session: clear its cookies and let them sign in again.
    await supabase.auth.signOut({ scope: "local" });
  }
  return response;
}
