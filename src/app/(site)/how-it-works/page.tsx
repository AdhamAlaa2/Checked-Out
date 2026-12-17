import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { LinkButton } from "@/components/ui/link-button";
import { TeeSpecDrawing } from "@/components/marketing/illustrations";
import { isSupabaseConfigured } from "@/lib/supabase/public-env";
import { getDeliveryZones } from "@/lib/queries";
import { formatEGP } from "@/lib/money";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getI18n();
  return {
    title: tr("How it works", "كيف نعمل"),
    description: tr(
      "How Checked Out authenticates, grades, measures and delivers every pre-owned item.",
      "كيف تتحقق Checked Out من أصالة كل قطعة مستعملة وتقيّمها وتقيسها وتوصّلها.",
    ),
  };
}

export default async function HowItWorks() {
  const { tr, locale } = await getI18n();
  const zones = isSupabaseConfigured ? await getDeliveryZones() : [];

  const grades = [
    ["5.0", tr("New with tags", "جديد بالتيكت"), tr("Never worn. Original tags attached.", "لم يُلبس أبداً، والتيكت الأصلي موجود.")],
    ["4.5", tr("Like new", "كالجديد"), tr("Worn once or twice. No visible signs of wear.", "لُبس مرة أو مرتين، بدون أي أثر استخدام ظاهر.")],
    ["4.0", tr("Excellent", "ممتاز"), tr("Light wear you'd only notice up close. Nothing to disclose beyond that.", "استخدام خفيف لا يُلاحظ إلا عن قرب، ولا شيء غير ذلك.")],
    ["3.5", tr("Very good", "جيد جداً"), tr("Gentle wear such as slight softening or minor fading. Every mark is listed.", "استخدام بسيط مثل ليونة خفيفة أو بهتان طفيف، وكل علامة مذكورة.")],
    ["3.0", tr("Good", "جيد"), tr("Clearly worn with visible wear, fully described and photographed.", "مستعمل بوضوح وآثار الاستخدام ظاهرة، وكلها موصوفة ومصوّرة.")],
    ["2.0–2.5", tr("Fair", "مقبول"), tr("Noticeable wear or a repairable flaw, priced accordingly.", "استخدام ملحوظ أو عيب قابل للإصلاح، والسعر على هذا الأساس.")],
  ];
  const measures = [
    [tr("Tops & jackets", "البلوزات والجواكت"), tr("Chest (armpit to armpit), length (shoulder seam to hem), shoulder width, sleeve.", "الصدر (من الإبط للإبط)، الطول (من خياطة الكتف للذيل)، عرض الكتف، الكُم.")],
    [tr("Trousers & jeans", "البناطيل والجينز"), tr("Waist, inseam, rise, thigh, leg opening.", "الوسط، طول الرجل الداخلي، الوسط للمنفرج، الفخذ، فتحة الرجل.")],
    [tr("Dresses", "الفساتين"), tr("Chest, waist, total length.", "الصدر، الوسط، الطول الكلي.")],
    [tr("Shoes", "الأحذية"), tr("Insole length and width, heel height where relevant.", "طول وعرض النعل الداخلي، وارتفاع الكعب عند الحاجة.")],
    [tr("Bags", "الشنط"), tr("Width, height, depth and strap drop.", "العرض، الارتفاع، العمق، وطول الحزام.")],
  ];

  return (
    <div>
      <header className="border-b">
        <div className="container-page grid items-center gap-10 py-14 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-muted-foreground">{tr("How it works", "كيف نعمل")}</p>
            <h1 className="mt-4 font-display text-5xl leading-[0.95] tracking-tight text-balance sm:text-6xl">
              {tr("What “checked” actually means.", "ماذا تعني كلمة «مفحوص» فعلاً.")}
            </h1>
            <p className="mt-6 max-w-lg leading-relaxed text-muted-foreground">
              {tr(
                "Sellers don't list items on Checked Out — they send them to us. Nothing goes on sale until it has passed five steps in our studio. Here is exactly what happens, and what every number on a listing means.",
                "البائعون لا يعرضون القطع بأنفسهم على Checked Out — بل يرسلونها لنا. لا شيء يُعرض للبيع قبل أن يمر بخمس مراحل في الاستوديو. هذا بالضبط ما يحدث، ومعنى كل رقم في صفحة المنتج.",
              )}
            </p>
          </div>
          <div className="bg-paper-grid hidden rounded-3xl border p-8 md:block">
            <TeeSpecDrawing className="mx-auto max-w-[360px]" />
          </div>
        </div>
      </header>

      <div className="container-page max-w-4xl divide-y">
        <Section n="01" title={tr("Proof check", "فحص الإثبات")}>
          <p>
            {tr(
              "We look at the papers that come with the item: the store receipt or order email, original tags or box, and for items bought abroad the flight ticket. We check they match the item, then we look at the item itself: labels, care tags, stitching, hardware and materials.",
              "نفحص الأوراق المرفقة بالقطعة: فاتورة المتجر أو إيميل الطلب، التيكت أو العلبة الأصلية، ولو كانت مشتراة من الخارج تذكرة الطيران. نتأكد أنها تطابق القطعة، ثم نفحص القطعة نفسها: الليبل، تيكت العناية، الخياطة، الإكسسوارات المعدنية والخامات.",
            )}
          </p>
          <p>
            {tr(
              "Every listing shows the proof we saw: Receipt + tags, Bought abroad, Original tags, or none. We do not claim a brand check we cannot prove. Anything that looks fake is never listed, goes back to the seller and lowers their rating. If you doubt an item after delivery, the money-back promise covers you.",
              "كل صفحة منتج تعرض الإثبات الذي رأيناه: فاتورة + تيكت، مشتراة من الخارج، تيكت أصلي، أو لا شيء. لا ندّعي فحص ماركة لا نستطيع إثباته. أي قطعة تبدو مقلدة لا تُعرض أبداً، وتعود للبائع وتخفض تقييمه. ولو شككت في قطعة بعد الاستلام، يحميك ضمان استرداد الأموال.",
            )}
          </p>
        </Section>

        <Section n="02" title={tr("Quality grade", "درجة الحالة")}>
          <p>{tr("Every item gets a score out of 5, in half steps, together with a written condition report.", "كل قطعة تحصل على درجة من 5، بأنصاف درجات، مع تقرير مكتوب عن حالتها.")}</p>
          <table className="mt-2 w-full text-sm">
            <tbody className="divide-y">
              {grades.map(([score, name, desc]) => (
                <tr key={score}>
                  <td className="w-20 py-3 font-mono font-medium tabular-nums">{score}</td>
                  <td className="w-32 py-3 font-medium">{name}</td>
                  <td className="py-3 text-muted-foreground">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm text-muted-foreground">{tr("Anything below 2.0 is not accepted for sale.", "أي قطعة أقل من 2.0 لا تُقبل للبيع.")}</p>
        </Section>

        <Section n="03" title={tr("Measurements", "المقاسات")}>
          <p>
            {tr(
              "Sizes on labels vary between brands and change after washing, so we measure every piece laid flat, in millimetres. To check the fit, measure something you own that fits well the same way and compare.",
              "المقاس المكتوب على الليبل يختلف من ماركة لأخرى ويتغير بعد الغسيل، لذلك نقيس كل قطعة وهي مفرودة، بالمليمتر. لتعرف إن كانت ستناسبك، قِس قطعة عندك مقاسها مظبوط بنفس الطريقة وقارن.",
            )}
          </p>
          <dl className="mt-2 grid gap-3 sm:grid-cols-2">
            {measures.map(([k, v]) => (
              <div key={k} className="rounded-xl border p-4">
                <dt className="text-sm font-medium">{k}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section n="04" title={tr("Photography", "التصوير")}>
          <p>
            {tr(
              "We photograph the actual item in our studio under the same light, so colours are true. Every flaw noted in the condition report has its own close-up. What you see is exactly what arrives.",
              "نصوّر القطعة نفسها في الاستوديو تحت نفس الإضاءة، فتظهر الألوان على حقيقتها. وكل عيب مذكور في تقرير الحالة له صورة مقرّبة. ما تراه هو بالضبط ما يصلك.",
            )}
          </p>
        </Section>

        <Section n="05" title={tr("Price", "السعر")}>
          <p>
            {tr(
              "Our team values each item based on the brand, the grade and what similar items have sold for. The seller keeps our price or sets their own before anything goes on sale — there is no haggling. When an item is priced below our valuation, we show you our valuation next to the price.",
              "فريقنا يقيّم كل قطعة حسب الماركة والدرجة وأسعار بيع القطع المشابهة. البائع يختار سعرنا أو يحدد سعره قبل العرض — ولا يوجد فِصال. وإذا كان السعر أقل من تقييمنا نعرض لك تقييمنا بجانب السعر.",
            )}
          </p>
        </Section>

        <Section n="06" title={tr("Paying", "الدفع")} id="payment">
          <p>
            {tr(
              "You pay the item price, a 5% buyer protection fee and delivery. The full total is shown before you pay. Pay by card or mobile wallet, from your Checked Out wallet balance, or in cash on delivery for orders under EGP 1,500. We hold the seller's money until your protection period ends.",
              "تدفع سعر القطعة ورسوم حماية المشتري 5% والتوصيل، والإجمالي كاملاً يظهر قبل الدفع. ادفع بالكارت أو المحفظة الإلكترونية أو من رصيد محفظتك في Checked Out، أو نقداً عند الاستلام للطلبات الأقل من 1,500 جنيه. نحتفظ بأموال البائع حتى تنتهي فترة حمايتك.",
            )}
          </p>
        </Section>

        <Section n="07" title={tr("Delivery", "التوصيل")} id="delivery">
          <p>
            {tr(
              "Every order ships from our studio within 24–48 hours. When your order is on its way, you receive a 4-digit code; the courier hands the parcel over only when you give it to them.",
              "كل طلب يُشحن من الاستوديو خلال 24–48 ساعة. عندما يكون طلبك في الطريق يصلك كود من 4 أرقام، ولا يسلّمك المندوب الطرد إلا بعد أن تعطيه الكود.",
            )}
          </p>
          {zones.length > 0 && (
            <table className="mt-2 w-full text-sm">
              <tbody className="divide-y">
                {zones.map((z) => (
                  <tr key={z.id}>
                    <td className="py-3 font-medium">{locale === "ar" && z.name_ar ? z.name_ar : z.name}</td>
                    <td className="py-3 text-muted-foreground">{z.eta_hours_min}–{z.eta_hours_max} {tr("hours", "ساعة")}</td>
                    <td className="py-3 text-end tabular-nums">{formatEGP(z.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section n="08" title={tr("Buyer protection", "حماية المشتري")}>
          <p>
            {tr(
              "You have 72 hours after delivery to tell us if an item isn't as described — wrong item, a flaw we didn't disclose, or doubts about authenticity. Open a request from your order page and we'll refund you to your wallet instantly or to your card.",
              "لديك 72 ساعة بعد الاستلام لتخبرنا إن كانت القطعة مختلفة عن الوصف — قطعة خطأ، عيب لم نذكره، أو شك في أصالتها. افتح طلباً من صفحة الطلب وسنرد لك المبلغ فوراً في محفظتك أو على كارتك.",
            )}
          </p>
        </Section>

        <Section n="09" title={tr("Auctions", "المزادات")}>
          <p>
            {tr(
              "Some sellers choose to auction their item for one to four weeks. Enter the most you're willing to pay and we bid on your behalf, only as much as needed to keep you in the lead. Nobody else sees your maximum.",
              "بعض البائعين يختارون عرض القطعة في مزاد لمدة من أسبوع إلى أربعة أسابيع. أدخل أقصى مبلغ تقبل دفعه ونزايد نحن نيابةً عنك بقدر ما يلزم فقط لتبقى في المقدمة. لا أحد يرى الحد الأقصى الخاص بك.",
            )}
          </p>
          <p>
            {tr(
              "While you lead, your maximum bid plus fees is reserved from your wallet. If someone outbids you, it's released straight away. A bid in the final five minutes extends the auction by five minutes. When it ends, the winner is charged automatically and the order ships like any other.",
              "طالما أنت في المقدمة، يُحجز أقصى مبلغ لك مع الرسوم من محفظتك، وإذا زايد عليك أحد يُفك الحجز فوراً. أي مزايدة في آخر خمس دقائق تمدّ المزاد خمس دقائق أخرى. عند الانتهاء يُخصم المبلغ من الفائز تلقائياً ويُشحن الطلب مثل أي طلب آخر.",
            )}
          </p>
        </Section>
      </div>

      <div className="container-page flex flex-col gap-3 py-16 sm:flex-row">
        <LinkButton href="/shop" size="lg" className="h-11 px-6">{tr("Browse the collection", "تصفّح المجموعة")} <ArrowRight /></LinkButton>
        <LinkButton href="/sell" size="lg" variant="outline" className="h-11 px-6">{tr("How selling works", "كيف تبيع معنا")}</LinkButton>
      </div>
    </div>
  );
}

function Section({ n, title, id, children }: { n: string; title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-24 gap-4 py-10 md:grid-cols-[200px_1fr]">
      <div>
        <p className="font-mono text-xs text-muted-foreground">{n}</p>
        <h2 className="mt-1 font-display text-2xl tracking-tight">{title}</h2>
      </div>
      <div className="space-y-4 leading-relaxed">{children}</div>
    </section>
  );
}
