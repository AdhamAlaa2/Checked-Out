import { Check, Sparkles } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { subscribe, toggleAutoRenew } from "@/lib/actions/seller";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { nowMs } from "@/lib/time";

type Plan = {
  id: string; code: string; name: string; tier: string; price: number; price_usd_cents: number;
  monthly_submission_limit: number | null; perks: string[];
};

const PERKS_AR: Record<string, string[]> = {
  seller_monthly: ["إرسال حتى 30 قطعة شهرياً", "توثيق وتقييم وتصوير في الاستوديو", "عرض بسعر ثابت أو في مزاد", "لوحة البائع وسحب الأرباح"],
  seller_premium: [
    "إرسال حتى 100 قطعة شهرياً",
    "أولوية في الفحص: قطعك في أول كل طابور",
    "تصوير مميز: 6 صور على الأقل مع صور مقرّبة للتفاصيل",
    "خصم 50% على التوصيل لمشتري قطعك",
    "عمولة أقل: 8% بدلاً من 10%",
    "شارة «بائع مميز» على معروضاتك",
  ],
};

export default async function SubscriptionPage({ searchParams }: PageProps<"/seller/subscription">) {
  const session = await requireSession("/seller/subscription");
  const { paid } = await searchParams;
  const supabase = await createClient();
  const { tr, dl, locale } = await getI18n();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [{ data: plansData, error: plansError }, { data: sub }, { data: wallet }, { count: usedThisMonth }] = await Promise.all([
    // select * so the page still works if a plan column is missing (e.g. a database update not applied yet)
    supabase.from("subscription_plans").select("*").eq("is_active", true).order("price"),
    supabase.from("seller_subscriptions").select("*").eq("user_id", session.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("wallets").select("available_balance").eq("user_id", session.userId).maybeSingle(),
    supabase.from("item_submissions").select("id", { count: "exact", head: true }).eq("seller_id", session.userId).gte("created_at", monthStart.toISOString()),
  ]);
  const plans = ((plansData ?? []) as Plan[]).map((p) => ({ ...p, tier: p.tier ?? "standard", perks: Array.isArray(p.perks) ? p.perks : [] }));
  if (plansError) console.error("subscription plans:", plansError);
  const active = session.hasActiveSubscription;
  const currentPlan = active ? plans.find((p) => p.id === sub?.plan_id) : undefined;
  const balance = wallet?.available_balance ?? 0;
  // Renewing early is only offered in the last week of the paid month.
  const RENEW_WINDOW_DAYS = 7;
  const periodEnd = active && sub?.current_period_end ? new Date(sub.current_period_end).getTime() : null;
  const daysLeft = periodEnd ? Math.max(0, Math.ceil((periodEnd - nowMs()) / 864e5)) : null;
  const renewOpen = daysLeft !== null && daysLeft <= RENEW_WINDOW_DAYS;
  const renewOpensOn = periodEnd ? new Date(periodEnd - RENEW_WINDOW_DAYS * 864e5).toLocaleDateString(dl, { dateStyle: "long" }) : "";
  const daysLeftText = daysLeft === null ? "" : daysLeft === 1 ? tr("1 day left", "يوم واحد متبقٍ") : tr(`${daysLeft} days left`, `متبقٍ ${daysLeft} يوم`);

  return (
    <>
      <PageHeader
        title={tr("Seller membership", "اشتراك البائع")}
        description={tr("Required to submit items for authentication and sale. Pick the plan that fits how much you sell.", "مطلوب لإرسال القطع للفحص والبيع. اختر الباقة المناسبة لحجم مبيعاتك.")}
      />
      {paid && !active && (
        <p className="mb-4 rounded-xl bg-muted p-3 text-sm">{tr("Payment received — activating your membership. Refresh in a few seconds.", "تم استلام الدفع — جارٍ تفعيل اشتراكك. حدّث الصفحة بعد ثوانٍ.")}</p>
      )}

      {active && sub && currentPlan && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border p-5 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p>
              {tr("Your plan:", "باقتك:")} <strong>{currentPlan.name}</strong> · {tr("active until", "نشطة حتى")}{" "}
              <strong>{new Date(sub.current_period_end).toLocaleDateString(dl, { dateStyle: "long" })}</strong>
              {" · "}
              <span className={renewOpen ? "font-medium text-destructive" : "text-muted-foreground"}>{daysLeftText}</span>
            </p>
            {currentPlan.monthly_submission_limit && (
              <p className="mt-1 text-muted-foreground">
                {tr(
                  `${usedThisMonth ?? 0} of ${currentPlan.monthly_submission_limit} items submitted this month`,
                  `أرسلت ${usedThisMonth ?? 0} من ${currentPlan.monthly_submission_limit} قطعة هذا الشهر`,
                )}
              </p>
            )}
          </div>
          <form action={toggleAutoRenew}>
            <input type="hidden" name="cancel" value={sub.cancel_at_period_end ? "0" : "1"} />
            <Button variant="outline" type="submit">
              {sub.cancel_at_period_end ? tr("Resume auto-renew", "استئناف التجديد التلقائي") : tr("Cancel at period end", "إلغاء في نهاية المدة")}
            </Button>
          </form>
        </div>
      )}

      {plans.length === 0 && (
        <div role="alert" className="mb-6 rounded-2xl border border-destructive/40 bg-destructive/5 p-5 text-sm">
          <p className="font-medium">{tr("Membership plans couldn't be loaded.", "تعذّر تحميل باقات الاشتراك.")}</p>
          <p className="mt-1 text-muted-foreground">
            {plansError
              ? `${plansError.code ?? ""} ${plansError.message}`
              : tr("No active plans were found in the database.", "لا توجد باقات نشطة في قاعدة البيانات.")}
          </p>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {plans.map((plan) => {
          const isCurrent = currentPlan?.id === plan.id;
          const premium = plan.tier === "premium";
          // Switching down from Premium waits until the paid month ends.
          const blocked = !!currentPlan && !isCurrent && currentPlan.tier === "premium";
          const perks = locale === "ar" && PERKS_AR[plan.code] ? PERKS_AR[plan.code] : plan.perks;
          const name = locale === "ar" ? (premium ? "المميزة" : "الأساسية") : plan.name;
          return (
            <section key={plan.id} className={cn("flex flex-col rounded-3xl border p-6 sm:p-8", premium && "border-foreground", isCurrent && "ring-2 ring-foreground/10")}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                    {premium && <Sparkles className="size-4 text-gold" aria-hidden />} {name}
                  </p>
                  <p className="mt-2 text-4xl font-semibold">
                    ${plan.price_usd_cents / 100}
                    <span className="text-base font-normal text-muted-foreground">{tr(" / month", " / شهرياً")}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">{tr("Charged as", "يُدفع بقيمة")} {formatEGP(plan.price)}</p>
                </div>
                {isCurrent && <StatusBadge status="active" />}
              </div>
              <ul className="mt-6 flex-1 space-y-2 text-sm">
                {perks.map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" /> {p}</li>)}
              </ul>
              <div className="mt-8 grid gap-2">
                {blocked ? (
                  <p className="text-sm text-muted-foreground">{tr("Available when your Premium month ends.", "متاحة بعد انتهاء شهر الباقة المميزة.")}</p>
                ) : isCurrent && !renewOpen ? (
                  <div className="rounded-xl bg-muted/50 p-4 text-sm">
                    <p className="font-medium">{daysLeftText}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      {tr(`Renewal opens on ${renewOpensOn}, 7 days before your month ends.`, `يُتاح التجديد يوم ${renewOpensOn}، قبل انتهاء شهرك بـ 7 أيام.`)}
                    </p>
                  </div>
                ) : (
                  <>
                    {isCurrent && (
                      <p className="text-xs text-muted-foreground">
                        {tr(`${daysLeftText} — renewing adds a month after your current one ends, so you don't lose any days.`, `${daysLeftText} — التجديد يضيف شهراً بعد انتهاء شهرك الحالي، فلا تخسر أي يوم.`)}
                      </p>
                    )}
                    {!isCurrent && currentPlan && (
                      <p className="text-xs text-muted-foreground">{tr("Upgrading starts a new month today.", "الترقية تبدأ شهراً جديداً من اليوم.")}</p>
                    )}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <ActionForm action={subscribe}>
                        <input type="hidden" name="method" value="card" />
                        <input type="hidden" name="plan" value={plan.code} />
                        <SubmitButton size="lg" variant={premium ? "default" : "outline"} className="h-11 w-full">
                          {isCurrent ? tr("Renew by card", "جدّد بالكارت") : currentPlan ? tr("Upgrade by card", "ترقية بالكارت") : tr("Pay by card", "ادفع بالكارت")}
                        </SubmitButton>
                      </ActionForm>
                      <ActionForm action={subscribe}>
                        <input type="hidden" name="method" value="wallet" />
                        <input type="hidden" name="plan" value={plan.code} />
                        <SubmitButton size="lg" variant="outline" className="h-11 w-full" disabled={balance < plan.price}>
                          {tr("From wallet", "من المحفظة")} ({formatEGP(balance)})
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <aside className="mt-8 space-y-3 rounded-2xl bg-muted/50 p-5 text-sm">
        <p className="font-semibold">{tr("What happens next", "ماذا بعد")}</p>
        <ol className="list-decimal space-y-1 ps-4 text-muted-foreground">
          <li>{tr("Submit your item details and photos", "أرسل بيانات القطعة وصورها")}</li>
          <li>{tr("Drop off at our studio or book a pickup", "سلّمها في الاستوديو أو احجز استلاماً")}</li>
          <li>{tr("We authenticate, grade, measure and price it", "نفحص الأصالة ونقيّم ونقيس ونسعّر")}</li>
          <li>{tr("You approve our price or set your own", "توافق على سعرنا أو تحدد سعرك")}</li>
          <li>{tr("We photograph it and it goes on sale", "نصوّرها وتُعرض للبيع")}</li>
        </ol>
      </aside>
    </>
  );
}
