import Link from "next/link";
import { requireSeller } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatEGP } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { LinkButton } from "@/components/ui/link-button";
import { SellerRating } from "@/components/marketplace/seller-rating";

export default async function SellerOverview() {
  const session = await requireSeller();
  const supabase = await createClient();
  const { tr } = await getI18n();
  const [{ data: subs }, { data: products }, { data: sales }, { data: wallet }] = await Promise.all([
    supabase.from("item_submissions").select("id, code, title, status, updated_at").eq("seller_id", session.userId).order("updated_at", { ascending: false }).limit(6),
    supabase.from("products").select("status").eq("seller_id", session.userId),
    supabase.from("seller_sales").select("seller_net, escrow_released_at"),
    supabase.from("wallets").select("available_balance").eq("user_id", session.userId).maybeSingle(),
  ]);
  const count = (s: string) => (products ?? []).filter((p) => p.status === s).length;
  const pending = (sales ?? []).filter((s) => !s.escrow_released_at).reduce((a, s) => a + s.seller_net, 0);
  const earned = (sales ?? []).reduce((a, s) => a + s.seller_net, 0);
  const awaiting = (subs ?? []).filter((s) => s.status === "assessment_ready");

  return (
    <>
      <PageHeader title={tr("Seller studio", "استوديو البائع")} actions={<LinkButton href="/seller/submit">{tr("Submit an item", "أرسل قطعة")}</LinkButton>} />
      {!session.hasActiveSubscription && (
        <div className="mb-6 rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          {tr("Your membership is not active.", "اشتراكك غير نشط.")}{" "}
          <Link href="/seller/subscription" className="font-medium underline">{tr("Renew", "جدّد")}</Link>{" "}
          {tr("to submit new items.", "لإرسال قطع جديدة.")}
        </div>
      )}
      {awaiting.length > 0 && (
        <div className="mb-6 rounded-2xl border border-gold bg-gold/10 p-4 text-sm">
          {tr(`${awaiting.length} assessment${awaiting.length > 1 ? "s" : ""} waiting for your decision.`, `${awaiting.length} تقييم في انتظار قرارك.`)}{" "}
          <Link href={`/seller/submissions/${awaiting[0].id}`} className="font-medium underline">{tr("Review now", "راجع الآن")}</Link>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={tr("Live listings", "المعروض الآن")} value={count("listed") + count("in_auction")} />
        <StatCard label={tr("Items sold", "قطع مباعة")} value={(sales ?? []).length} />
        <StatCard label={tr("Pending release", "في انتظار الإفراج")} value={formatEGP(pending)} hint={tr("Released 72h after delivery", "تُفرج بعد 72 ساعة من التسليم")} />
        <StatCard label={tr("Wallet", "المحفظة")} value={formatEGP(wallet?.available_balance ?? 0)} hint={`${tr("Lifetime", "الإجمالي")} ${formatEGP(earned)}`} />
      </div>
      <div className="mt-6 rounded-2xl border p-4 text-sm">
        <p className="font-semibold">{tr("Your seller rating", "تقييمك كبائع")}</p>
        <SellerRating className="mt-1 text-muted-foreground" rating={session.profile?.seller_rating == null ? null : Number(session.profile.seller_rating)}
          sales={session.profile?.seller_sales_count ?? 0} problems={session.profile?.seller_problem_count ?? 0} />
        <p className="mt-2 text-muted-foreground">
          {tr("Buyers see this on your items. Each sale that passes our checks raises it; each fake or wrongly described item lowers it as much as three good sales.", "يرى المشترون هذا على قطعك. كل بيعة تجتاز فحوصاتنا ترفعه، وكل قطعة مقلدة أو موصوفة بشكل خاطئ تخفضه بقدر ثلاث بيعات جيدة.")}{" "}
          <Link href="/promise#rating" className="underline">{tr("How it works", "كيف يعمل")}</Link>
        </p>
      </div>
      <h2 className="mt-10 text-lg font-semibold">{tr("Recent submissions", "أحدث الإرسالات")}</h2>
      <ul className="mt-3 divide-y rounded-2xl border">
        {(subs ?? []).map((s) => (
          <li key={s.id}>
            <Link href={`/seller/submissions/${s.id}`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-muted/50">
              <span><span className="font-medium">{s.title}</span> <span className="text-muted-foreground">· {s.code}</span></span>
              <StatusBadge status={s.status} />
            </Link>
          </li>
        ))}
        {!subs?.length && <li className="p-4 text-sm text-muted-foreground">{tr("No submissions yet.", "لا توجد إرسالات بعد.")}</li>}
      </ul>
    </>
  );
}
