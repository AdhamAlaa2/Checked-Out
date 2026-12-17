import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "./signup-form";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getI18n();
  return { title: tr("Create account", "إنشاء حساب") };
}

export default async function SignupPage() {
  const { tr, t } = await getI18n();
  return (
    <div>
      <h1 className="font-display text-4xl tracking-tight">{tr("Join Checked Out", "انضم إلى Checked Out")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{tr("Checked pre-owned fashion, delivered across Cairo & Giza.", "أزياء مستعملة مفحوصة، نوصّلها في القاهرة والجيزة.")}</p>
      <div className="mt-8">
        <SignupForm />
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {tr("Already have an account?", "لديك حساب بالفعل؟")} <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">{t.common.signIn}</Link>
      </p>
    </div>
  );
}
