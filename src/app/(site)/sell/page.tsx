import type { Metadata } from "next";
import { ArrowRight, Check, X } from "lucide-react";
import { LinkButton } from "@/components/ui/link-button";
import { CategoryDrawing } from "@/components/marketing/illustrations";
import { isSupabaseConfigured } from "@/lib/supabase/public-env";
import { getSettingNumber } from "@/lib/queries";
import { bpsOf, formatEGP } from "@/lib/money";
import { getI18n } from "@/i18n/server";
import { getSession } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getI18n();
  return {
    title: tr("Sell with Checked Out", "بيع مع Checked Out"),
    description: tr(
      "Send us your pre-owned clothes, shoes and bags. We authenticate, photograph, price and sell them for you.",
      "أرسل لنا ملابسك وأحذيتك وشنطك المستعملة. نتحقق منها ونصوّرها ونسعّرها ونبيعها لك.",
    ),
  };
}

export default async function SellPage() {
  const { tr } = await getI18n();
  // Members skip the sign-up pitch: the main button goes straight to the submit form.
  const member = !!(await getSession())?.hasActiveSubscription;
  const cta = member
    ? { href: "/seller/submit", label: tr("Submit an item", "أرسل قطعة") }
    : { href: "/seller/subscription", label: tr("Become a seller", "ابدأ البيع") };
  const commissionBps = isSupabaseConfigured ? await getSettingNumber("seller_commission_bps", 1000) : 1000;
  const example = 100000; // 1,000 EGP
  const commission = bpsOf(example, commissionBps);
  const pct = commissionBps / 100;

  const steps = [
    [tr("Join as a seller", "اشترك كبائع"), tr("Standard is $5 a month for up to 30 items. Premium is $15 a month: up to 100 items, priority inspection, better photography and half-price delivery for your buyers. Charged in EGP; cancel whenever you like.", "الباقة الأساسية 5 دولار شهرياً لحتى 30 قطعة. الباقة المميزة 15 دولار شهرياً: حتى 100 قطعة، أولوية في الفحص، تصوير أفضل، وتوصيل بنصف السعر لمشتري قطعك. تُدفع بالجنيه ويمكنك الإلغاء في أي وقت.")],
    [tr("Tell us about the item", "عرّفنا بالقطعة"), tr("Add the brand, size and a few words about its history. Photos and a receipt help but aren't required.", "اكتب الماركة والمقاس وكلمتين عن تاريخها. الصور والفاتورة تساعد لكنها ليست إلزامية.")],
    [tr("Hand it over", "سلّمها لنا"), tr("Drop it at our studio with your reference number, or book a pickup in Cairo, Sheikh Zayed or 6th of October.", "أحضرها للاستوديو مع الرقم المرجعي، أو احجز استلاماً في القاهرة أو الشيخ زايد أو 6 أكتوبر.")],
    [tr("We inspect it", "نفحصها"), tr("Authentication, a quality grade out of 5, flat measurements in millimetres and a recommended price. Usually 2–4 working days.", "تحقق من الأصالة، ودرجة حالة من 5، ومقاسات بالمليمتر، وسعر مقترح. عادةً خلال 2–4 أيام عمل.")],
    [tr("You decide, then we photograph", "أنت تقرر، ثم نصوّر"), tr("Keep our price or set your own, as fixed price or a 1–4 week auction. We then photograph it in the studio and it goes on sale. Or decline and we return the item.", "اختر سعرنا أو حدّد سعرك، بسعر ثابت أو في مزاد من أسبوع إلى 4 أسابيع. بعدها نصوّرها في الاستوديو وتُعرض للبيع. أو ارفض ونعيد لك القطعة.")],
    [tr("Get paid", "استلم فلوسك"), tr("When it sells, we pack and deliver it. Your earnings reach your wallet 72 hours after delivery. Withdraw by InstaPay, mobile wallet or bank transfer.", "عند البيع نغلّفها ونوصّلها، وتصل أرباحك لمحفظتك بعد 72 ساعة من التسليم. اسحبها عبر إنستاباي أو المحفظة الإلكترونية أو تحويل بنكي.")],
  ];
  const accept = [
    tr("Clothing, shoes, bags and accessories in good condition", "ملابس وأحذية وشنط وإكسسوارات بحالة جيدة"),
    tr("Premium and luxury brands: Nike, Jordan, Levi's, Ralph Lauren, Gucci, Louis Vuitton and more", "ماركات مميزة وفاخرة: Nike وJordan وLevi's وRalph Lauren وGucci وLouis Vuitton وغيرها"),
    tr("Items with a quality grade of 2.0 or higher", "قطع بدرجة حالة 2.0 أو أعلى"),
  ];
  const decline = [
    tr("Counterfeits or items we can't authenticate", "القطع المقلدة أو التي لا نستطيع التحقق منها"),
    tr("Underwear, swimwear and items with stains we can't photograph honestly", "الملابس الداخلية وملابس السباحة والقطع ذات البقع التي لا يمكن تصويرها بأمانة"),
    tr("Heavily damaged items that need major repair", "القطع التالفة بشدة التي تحتاج إصلاحاً كبيراً"),
  ];
  const faq = [
    [tr("What if my item fails authentication?", "ماذا لو لم تجتز قطعتي فحص الأصالة؟"), tr("It isn't listed. We explain why and return it to you. Repeated counterfeit submissions close the account.", "لن تُعرض. نشرح لك السبب ونعيدها إليك. وتكرار إرسال قطع مقلدة يؤدي لإغلاق الحساب.")],
    [tr("What if I don't like the recommended price?", "ماذا لو لم يعجبني السعر المقترح؟"), tr("Set your own price. If it's below our valuation, buyers see our valuation next to it — a strong reason to buy. If it's above, we don't show ours. You can also run an auction or ask for the item back.", "حدّد سعرك بنفسك. إذا كان أقل من تقييمنا يرى المشترون تقييمنا بجانبه — وهذا سبب قوي للشراء. وإذا كان أعلى لا نعرض تقييمنا. ويمكنك أيضاً عمل مزاد أو طلب استرجاع القطعة.")],
    [tr("What if it doesn't sell?", "ماذا لو لم تُبع؟"), tr("You can lower the price, switch to an auction, or ask for it back at any time.", "يمكنك تخفيض السعر أو التحويل لمزاد أو طلب استرجاعها في أي وقت.")],
    [tr("Is my item safe while you have it?", "هل قطعتي في أمان معكم؟"), tr("Every item is logged to a numbered shelf in our studio, and every move is recorded until it's delivered or returned to you.", "كل قطعة مسجلة على رف مرقّم في الاستوديو، وكل حركة لها تُسجَّل حتى تُسلَّم للمشتري أو تعود إليك.")],
    [tr("When can I withdraw my money?", "متى يمكنني سحب فلوسي؟"), tr("Earnings are released 72 hours after delivery, once the buyer's protection period ends. You'll need to verify your ID once before your first withdrawal.", "تُتاح الأرباح بعد 72 ساعة من التسليم بانتهاء فترة حماية المشتري. ستحتاج لتوثيق هويتك مرة واحدة قبل أول سحب.")],
  ];

  return (
    <div>
      <header className="border-b">
        <div className="container-page grid items-center gap-10 py-14 md:grid-cols-[1.3fr_1fr] md:py-20">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-muted-foreground">{tr("Sell with us", "بيع معنا")}</p>
            <h1 className="mt-4 font-display text-5xl leading-[0.95] tracking-tight text-balance sm:text-6xl">
              {tr("You hand it over. We do the selling.", "سلّمها لنا، ونحن نبيعها.")}
            </h1>
            <p className="mt-6 max-w-lg leading-relaxed text-muted-foreground">
              {tr(
                "No photos to take, no messages to answer, no strangers to meet. We check, photograph and price your item, find the buyer and deliver it. You only approve the price.",
                "لا صور تلتقطها، ولا رسائل ترد عليها، ولا غرباء تقابلهم. نحن نفحص القطعة ونصوّرها ونسعّرها ونجد المشتري ونوصّلها. أنت فقط توافق على السعر.",
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href={cta.href} size="lg" className="h-11 px-6">{cta.label} <ArrowRight /></LinkButton>
              <LinkButton href="/how-it-works" size="lg" variant="ghost" className="h-11 px-4">{tr("How we check items", "كيف نفحص القطع")}</LinkButton>
            </div>
          </div>
          <div className="hidden grid-cols-2 gap-3 md:grid">
            {["men", "shoes", "bags", "accessories"].map((k) => (
              <div key={k} className="bg-paper-grid flex aspect-square items-center justify-center rounded-2xl border p-8">
                <CategoryDrawing kind={k} className="max-w-[96px]" />
              </div>
            ))}
          </div>
        </div>
      </header>

      <section className="container-page py-16">
        <h2 className="font-display text-3xl tracking-tight sm:text-4xl">{tr("Six steps, most of them ours.", "ست خطوات، معظمها علينا.")}</h2>
        <ol className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
          {steps.map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[2.5rem_1fr] border-t pt-5">
              <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
              <div>
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y bg-muted/30">
        <div className="container-page grid gap-10 py-16 md:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl tracking-tight sm:text-4xl">{tr("What you earn", "كم تكسب")}</h2>
            <p className="mt-4 max-w-md leading-relaxed text-muted-foreground">
              {tr(
                `You pay a commission of ${pct}% only when your item sells. Nothing is charged for items that don't sell or that you decide to take back.`,
                `تدفع عمولة ${pct}% فقط عند بيع القطعة. لا توجد أي رسوم على القطع التي لا تُباع أو التي تقرر استرجاعها.`,
              )}
            </p>
          </div>
          <div className="rounded-2xl border bg-card p-6">
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              {tr("Example: an item sells for", "مثال: قطعة بيعت بـ")} <span dir="ltr">{formatEGP(example)}</span>
            </p>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><dt>{tr("Sale price", "سعر البيع")}</dt><dd className="tabular-nums">{formatEGP(example)}</dd></div>
              <div className="flex justify-between text-muted-foreground"><dt>{tr("Commission", "العمولة")} ({pct}%)</dt><dd className="tabular-nums" dir="ltr">−{formatEGP(commission)}</dd></div>
              <div className="flex justify-between border-t pt-3 text-base font-semibold"><dt>{tr("You receive", "تستلم")}</dt><dd className="tabular-nums">{formatEGP(example - commission)}</dd></div>
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              {tr(
                "The buyer pays the 5% buyer protection fee and delivery on top — they don't come out of your earnings.",
                "المشتري يدفع رسوم الحماية 5% والتوصيل فوق السعر — ولا تُخصم من أرباحك.",
              )}
            </p>
          </div>
        </div>
      </section>

      <section className="container-page grid gap-10 py-16 md:grid-cols-2">
        <div>
          <h2 className="text-lg font-semibold">{tr("What we accept", "ما نقبله")}</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {accept.map((a) => <li key={a} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{a}</li>)}
          </ul>
        </div>
        <div>
          <h2 className="text-lg font-semibold">{tr("What we don't", "ما لا نقبله")}</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {decline.map((a) => <li key={a} className="flex gap-2"><X className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{a}</li>)}
          </ul>
        </div>
      </section>

      <section className="container-page border-t py-16">
        <h2 className="font-display text-3xl tracking-tight sm:text-4xl">{tr("Common questions", "أسئلة شائعة")}</h2>
        <div className="mt-8 divide-y border-y">
          {faq.map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
        <LinkButton href={cta.href} size="lg" className="mt-10 h-11 px-6">{cta.label} <ArrowRight /></LinkButton>
      </section>
    </div>
  );
}
