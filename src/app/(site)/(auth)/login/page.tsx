import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.common.signIn };
}


export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const { tr } = await getI18n();
  const ERRORS: Record<string, string> = {
    google: tr("Google sign-in isn't available right now. Please use your email and password.", "تسجيل الدخول بجوجل غير متاح حالياً. استخدم البريد الإلكتروني وكلمة المرور."),
    link: tr("That link has expired or was already used. Please sign in, or request a new link.", "هذا الرابط انتهت صلاحيته أو استُخدم من قبل. سجّل الدخول أو اطلب رابطاً جديداً."),
  };
  const nextPath = typeof next === "string" ? next : "/account";
  const errorText = typeof error === "string" ? ERRORS[error] : undefined;
  return (
    <div>
      <h1 className="font-display text-4xl tracking-tight">{tr("Welcome back", "أهلاً بعودتك")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{tr("Sign in to shop, bid and manage your items.", "سجّل الدخول لتتسوق وتزايد وتتابع قطعك.")}</p>
      {errorText && <p role="alert" className="mt-6 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{errorText}</p>}
      <div className="mt-8">
        <LoginForm next={nextPath} />
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {tr("New to Checked Out?", "جديد على Checked Out؟")} <Link href="/signup" className="font-medium text-foreground underline-offset-4 hover:underline">{tr("Create an account", "أنشئ حساباً")}</Link>
      </p>
    </div>
  );
}
