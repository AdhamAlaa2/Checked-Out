"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/lib/action-result";

const safeNext = (v: FormDataEntryValue | null | undefined) => {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/account";
};

async function siteOrigin() {
  return getSiteUrl();
}

/** Map Supabase Auth errors to messages a customer understands. */
function authMessage(error: { message?: string; code?: string }): string {
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  if (code === "email_provider_disabled" || code === "signup_disabled" || msg.includes("signups not allowed") || msg.includes("signups are disabled")) {
    return "Sign-up with email is switched off right now. Please continue with Google, or try again later.";
  }
  if (code === "user_already_exists" || msg.includes("already registered")) {
    return "An account with this email already exists. Sign in instead, or reset your password.";
  }
  if (code === "weak_password") return "Please choose a stronger password.";
  if (code === "over_email_send_rate_limit" || msg.includes("rate limit")) {
    return "Too many emails sent in a short time. Please wait a few minutes and try again.";
  }
  if (code === "email_address_invalid") return "This email address can't be used. Please check it.";
  if (msg.includes("sending confirmation email") || msg.includes("error sending")) {
    return "We couldn't send the confirmation email. Please try again in a few minutes.";
  }
  return error.message || "Something went wrong. Please try again.";
}

const signupSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .transform((v) => (v.startsWith("01") ? `+2${v}` : v))
    .pipe(z.string().regex(/^\+201[0125][0-9]{8}$/, "Enter an Egyptian mobile number, e.g. 010 1234 5678")),
  password: z
    .string()
    .min(10, "Use at least 10 characters")
    .regex(/[A-Za-z]/, "Include a letter")
    .regex(/[0-9]/, "Include a number"),
  intent: z.enum(["buyer", "seller", "both"]),
  terms: z.literal("on", { message: "You must accept the terms" }),
});

/**
 * Email confirmation is OFF by default (AUTH_REQUIRE_EMAIL_CONFIRMATION unset):
 * the account is created already confirmed with the service role, so sign-up
 * never depends on an email provider. Set AUTH_REQUIRE_EMAIL_CONFIRMATION=true
 * once SMTP is configured to send confirmation links instead.
 */
export async function signUp(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  const { full_name, email, phone, password, intent } = parsed.data;
  const metadata = { full_name, phone, intent };

  if (process.env.AUTH_REQUIRE_EMAIL_CONFIRMATION !== "true") {
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: metadata });
    if (error) {
      const exists = error.code === "email_exists" || /already/i.test(error.message);
      if (!exists) return { ok: false, message: authMessage(error) };
      // A half-finished earlier attempt (never confirmed) may be holding this email: complete it.
      const { data: prof } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
      const existing = prof ? (await admin.auth.admin.getUserById(prof.id)).data.user : null;
      if (!existing || existing.email_confirmed_at) {
        return { ok: false, message: "An account with this email already exists. Sign in instead, or reset your password." };
      }
      const { error: updError } = await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true, user_metadata: metadata });
      if (updError) return { ok: false, message: authMessage(updError) };
      await admin.from("profiles").update({ full_name }).eq("id", existing.id);
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) return { ok: false, message: "Your account was created. Please sign in." };
    redirect(`/onboarding?intent=${intent}`);
  }

  const origin = await siteOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: metadata,
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(`/onboarding?intent=${intent}`)}`,
    },
  });
  if (error) return { ok: false, message: authMessage(error) };
  // Supabase returns a user with no identities when the email is already registered (anti-enumeration).
  if (data.user && data.user.identities?.length === 0) {
    return { ok: false, message: "An account with this email already exists. Sign in instead, or reset your password." };
  }
  if (!data.session) {
    return { ok: true, message: "Check your inbox", data: { email } };
  }
  redirect(`/onboarding?intent=${intent}`);
}

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Enter your email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return {
        ok: false,
        message: "Please confirm your email first. We sent you a link when you signed up.",
        data: { unconfirmed: parsed.data.email },
      };
    }
    // Generic message: don't reveal whether the account exists.
    return { ok: false, message: "Incorrect email or password." };
  }
  // Staff land in their workspace unless they were heading somewhere specific.
  const requested = formData.get("next");
  if (!requested || requested === "/account") {
    const { data: roles } = await supabase.from("user_roles").select("role");
    if ((roles ?? []).some((r: { role: string }) => r.role !== "buyer" && r.role !== "seller")) redirect("/staff");
  }
  redirect(safeNext(requested));
}

export async function resendConfirmation(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  if (!email.success) return { ok: false, message: "Enter a valid email." };
  const origin = await siteOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: email.data,
    options: { emailRedirectTo: `${origin}/auth/callback?next=/onboarding` },
  });
  if (error) return { ok: false, message: authMessage(error) };
  return { ok: true, message: `We sent a new confirmation link to ${email.data}.` };
}

/** Google sign-in / sign-up (Supabase OAuth). New Google users land on onboarding. */
export async function signInWithGoogle(formData: FormData) {
  const origin = await siteOrigin();
  const next = safeNext(formData.get("next") ?? "/onboarding");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect(`/login?error=google`);
  redirect(data.url);
}

export async function sendPasswordReset(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = z.string().email().safeParse(formData.get("email"));
  if (email.success) {
    const origin = await siteOrigin();
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${origin}/auth/callback?next=/account/profile` });
  }
  return { ok: true, message: "If an account exists for that email, a reset link is on its way." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
