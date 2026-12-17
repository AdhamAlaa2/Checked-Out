import type { Metadata } from "next";
import { Gift, Plane, Receipt, ShieldCheck, Star, Tag } from "lucide-react";
import { LinkButton } from "@/components/ui/link-button";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { tr } = await getI18n();
  return {
    title: tr("Our promise", "وعدنا"),
    description: tr(
      "How Checked Out grades condition, shows proof of purchase and gives your money back if an item isn't as described.",
      "كيف تقيّم Checked Out الحالة، وتعرض إثبات الشراء، وتعيد أموالك إن لم تكن القطعة كما وُصفت.",
    ),
  };
}

export default async function PromisePage() {
  const { tr } = await getI18n();

  const grades = [
    [tr("New with tags", "جديدة بالتيكت"), tr("Never worn, original tags still attached.", "لم تُلبس، والتيكت الأصلي ما زال عليها.")],
    [tr("Like new", "كالجديدة"), tr("Worn once or twice. No marks you would notice.", "لُبست مرة أو مرتين. لا علامات ملحوظة.")],
    [tr("Excellent", "ممتازة"), tr("Light wear only. Every small mark is photographed.", "استعمال خفيف فقط. كل علامة صغيرة مصوّرة.")],
    [tr("Very good", "جيدة جداً"), tr("Clearly worn but looked after. Flaws listed and shown.", "مستعملة بوضوح لكن بعناية. العيوب مذكورة ومصوّرة.")],
    [tr("Good", "جيدة"), tr("Visible wear, priced for it. Nothing hidden.", "استعمال ظاهر، وسعرها يناسب ذلك. لا شيء مخفي.")],
    [tr("Fair", "مقبولة"), tr("Noticeable flaws, priced low. Every flaw photographed.", "عيوب واضحة، بسعر منخفض. كل عيب مصوّر.")],
  ];

  const proofs = [
    { icon: Receipt, name: tr("Receipt + tags", "فاتورة + تيكت"), body: tr("A store receipt or order email, and the original tags.", "فاتورة المحل أو إيميل الطلب، والتيكت الأصلي.") },
    { icon: Plane, name: tr("Bought abroad", "مشتراة من الخارج"), body: tr("A store receipt from abroad and a flight ticket or boarding pass.", "فاتورة محل من الخارج وتذكرة طيران أو بطاقة صعود.") },
    { icon: Tag, name: tr("Original tags", "تيكت أصلي"), body: tr("The original tags, box or packaging.", "التيكت الأصلي أو العلبة أو التغليف.") },
  ];

  return (
    <div className="container-page max-w-3xl space-y-12 py-10">
      <header>
        <p className="text-sm font-semibold text-primary">{tr("Our promise", "وعدنا")}</p>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl">{tr("Checked by us. Safe for you.", "نفحصها نحن. وتشتري بأمان.")}</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          {tr(
            "Every item gets three things: a condition grade from our own team, a clear label for the proof that came with it, and your money back if it isn't as described.",
            "كل قطعة تحصل على ثلاثة أشياء: تقييم للحالة من فريقنا، وتوضيح للإثبات المرفق بها، واسترداد أموالك إن لم تكن كما وُصفت.",
          )}
        </p>
      </header>

      <section aria-labelledby="grade">
        <h2 id="grade" className="flex items-center gap-2 text-2xl font-extrabold"><ShieldCheck className="size-6 text-success" aria-hidden /> {tr("1. We grade the condition", "١. نحن نقيّم الحالة")}</h2>
        <p className="mt-2 text-muted-foreground">{tr("The seller never picks the grade. Our team checks, measures and photographs every item, flaws included.", "البائع لا يختار التقييم أبداً. فريقنا يفحص كل قطعة ويقيسها ويصوّرها، بعيوبها.")}</p>
        <dl className="mt-5 divide-y rounded-2xl border bg-card">
          {grades.map(([g, d]) => (
            <div key={g} className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
              <dt className="font-bold">{g}</dt>
              <dd className="text-sm text-muted-foreground">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="proof">
        <h2 id="proof" className="flex items-center gap-2 text-2xl font-extrabold"><Receipt className="size-6 text-primary" aria-hidden /> {tr("2. We show the proof", "٢. نعرض الإثبات")}</h2>
        <p className="mt-2 text-muted-foreground">{tr("Our team looks at the papers that come with each item. You see the label; names, ID numbers and booking details stay private. Anything that looks fake is turned away.", "فريقنا يطّلع على الأوراق المرفقة بكل قطعة. أنت ترى التوضيح، والأسماء وأرقام الهوية وبيانات الحجز تبقى سرية. أي قطعة تبدو مقلّدة نرفضها.")}</p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          {proofs.map((p) => (
            <li key={p.name} className="rounded-2xl border bg-card p-4">
              <p.icon className="size-5 text-primary" aria-hidden />
              <p className="mt-2 font-bold">{p.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">{p.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">{tr("Items with no papers can still be sold. They carry no proof label, and the money-back promise still applies.", "القطع بدون أوراق يمكن بيعها أيضاً، لكن بدون توضيح إثبات، وضمان استرداد الأموال ما زال سارياً.")}</p>
      </section>

      <section aria-labelledby="money">
        <h2 id="money" className="flex items-center gap-2 text-2xl font-extrabold"><ShieldCheck className="size-6 text-success" aria-hidden /> {tr("3. Your money back", "٣. استرداد أموالك")}</h2>
        <ul className="mt-3 list-disc space-y-2 ps-5 text-muted-foreground">
          <li>{tr("Not as described? Tell us within 72 hours of delivery and get a full refund.", "ليست كما وُصفت؟ أبلغنا خلال 72 ساعة من الاستلام واسترد أموالك بالكامل.")}</li>
          <li>{tr("Paying cash on delivery? Open the parcel and check the item before you pay.", "الدفع عند الاستلام؟ افتح الشحنة وافحص القطعة قبل أن تدفع.")}</li>
          <li>{tr("Sellers are paid only after the return window ends.", "البائع يستلم أمواله فقط بعد انتهاء مدة الإرجاع.")}</li>
        </ul>
      </section>

      <section aria-labelledby="rating">
        <h2 id="rating" className="flex items-center gap-2 text-2xl font-extrabold"><Star className="size-6 text-gold" aria-hidden /> {tr("4. Sellers earn their rating", "٤. البائع يكسب تقييمه")}</h2>
        <p className="mt-2 text-muted-foreground">{tr("Every seller has a rating out of 5, shown on their items. Nobody can buy or write it: it comes from what we see.", "لكل بائع تقييم من 5 يظهر على قطعه. لا أحد يستطيع شراءه أو كتابته: هو نتيجة ما نراه نحن.")}</p>
        <ul className="mt-3 list-disc space-y-2 ps-5 text-muted-foreground">
          <li>{tr("It goes up with every sale that passes our checks and is not returned.", "يرتفع مع كل بيعة تجتاز فحوصاتنا ولا تُرجع.")}</li>
          <li>{tr("It goes down for every item that turns out fake or not as described. One problem weighs as much as three clean sales.", "ينخفض مع كل قطعة يتضح أنها تقليد أو ليست كما وُصفت. المشكلة الواحدة تساوي ثلاث بيعات سليمة.")}</li>
          <li>{tr("Sellers with fewer than three sales and no problems show as New seller.", "البائع الذي لديه أقل من ثلاث بيعات وبلا مشاكل يظهر كـ«بائع جديد».")}</li>
        </ul>
      </section>

      <section aria-labelledby="gift" className="rounded-[1.4rem] bg-foreground p-6 text-background sm:p-8">
        <h2 id="gift" className="flex items-center gap-2 text-2xl font-extrabold"><Gift className="size-6" aria-hidden /> {tr("Safe enough to give", "آمنة لتكون هدية")}</h2>
        <p className="mt-2 text-background/75">{tr("Items marked Gift-ready are new or like new and come with tags or a receipt. Add gift wrap, a note and a gift receipt with no price at checkout.", "القطع المكتوب عليها «جاهزة كهدية» جديدة أو كالجديدة ومعها تيكت أو فاتورة. أضف تغليف هدية وكارت وإيصال هدية بدون سعر عند الدفع.")}</p>
        <LinkButton href="/shop?gifts=1" className="mt-5 bg-background text-foreground hover:bg-background/90">{tr("Shop gifts", "تسوّق الهدايا")}</LinkButton>
      </section>
    </div>
  );
}
