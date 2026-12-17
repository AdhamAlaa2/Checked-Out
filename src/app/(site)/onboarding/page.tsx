import { redirect } from "next/navigation";
import { ShoppingBag, Store } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/forms/submit-button";
import { getI18n } from "@/i18n/server";

async function completeOnboarding(formData: FormData) {
  "use server";
  const session = await requireSession("/onboarding");
  const intent = String(formData.get("intent"));
  const supabase = await createClient();
  await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", session.userId);
  redirect(intent === "seller" || intent === "both" ? "/seller/subscription" : "/shop");
}

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const session = await requireSession("/onboarding");
  const { intent } = await searchParams;
  const { tr } = await getI18n();
  const name = session.profile?.full_name?.split(" ")[0] ?? "";
  const choice = typeof intent === "string" ? intent : "buyer";

  return (
    <div className="container-page max-w-2xl py-16">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">{tr(`Welcome${name ? `, ${name}` : ""}.`, `أهلاً${name ? ` ${name}` : ""}.`)}</h1>
      <p className="mt-2 text-muted-foreground">{tr("How will you use Checked Out? You can change this any time.", "كيف ستستخدم Checked Out؟ يمكنك التغيير في أي وقت.")}</p>
      <form action={completeOnboarding} className="mt-8 space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { v: "buyer", t: tr("Buyer", "مشتري"), d: tr("Shop verified items and join auctions.", "تسوّق قطعاً مفحوصة وشارك في المزادات."), I: ShoppingBag },
            { v: "seller", t: tr("Seller", "بائع"), d: tr("Send us items to authenticate & sell. $5/month.", "أرسل لنا قطعك لنفحصها ونبيعها. 5$ شهرياً."), I: Store },
            { v: "both", t: tr("Both", "الاثنين"), d: tr("Buy and sell with one account.", "اشترِ وبِع بحساب واحد."), I: Store },
          ].map(({ v, t, d, I }) => (
            <label key={v} className="cursor-pointer rounded-2xl border p-5 has-[:checked]:border-foreground has-[:checked]:bg-muted">
              <input type="radio" name="intent" value={v} defaultChecked={choice === v} className="sr-only" />
              <I className="size-5" aria-hidden />
              <p className="mt-3 font-semibold">{t}</p>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </label>
          ))}
        </div>
        <SubmitButton size="lg" className="h-11 px-6">{tr("Continue", "متابعة")}</SubmitButton>
      </form>
    </div>
  );
}
