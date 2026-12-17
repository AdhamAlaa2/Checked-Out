import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/public-env";
import { STAFF_ROLES, type AppRole, type Profile } from "@/lib/types";

export interface Session {
  userId: string;
  email: string | null;
  profile: Profile | null;
  roles: AppRole[];
  isStaff: boolean;
  isSeller: boolean;
  hasActiveSubscription: boolean;
}

/** Memoised per request. Uses getUser() so the JWT is verified by Supabase Auth. */
export const getSession = cache(async (): Promise<Session | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: roleRows }, { data: sub }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    supabase.rpc("has_active_subscription", { p_user: user.id }),
  ]);
  const roles = (roleRows ?? []).map((r: { role: AppRole }) => r.role);
  return {
    userId: user.id,
    email: user.email ?? null,
    profile: (profile as Profile | null) ?? null,
    roles,
    isStaff: roles.some((r) => STAFF_ROLES.includes(r)),
    isSeller: roles.includes("seller"),
    hasActiveSubscription: Boolean(sub),
  };
});

export async function requireSession(next = "/account"): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (session.profile && session.profile.status !== "active") redirect("/account-suspended");
  return session;
}

/** Require at least one of the roles (admins always pass). */
export async function requireRole(roles: AppRole[], next = "/"): Promise<Session> {
  const session = await requireSession(next);
  if (!session.roles.includes("admin") && !roles.some((r) => session.roles.includes(r))) {
    redirect("/forbidden");
  }
  return session;
}

export function hasRole(session: Session | null, ...roles: AppRole[]): boolean {
  if (!session) return false;
  return session.roles.includes("admin") || roles.some((r) => session.roles.includes(r));
}

/** Seller area guard: sends non-sellers to the membership page. */
export async function requireSeller(next = "/seller"): Promise<Session> {
  const session = await requireSession(next);
  if (!session.isSeller && !session.roles.includes("admin")) redirect("/seller/subscription");
  return session;
}
