import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle, CircleDot, ShieldCheck, XCircle } from "lucide-react";
import type React from "react";
import { requireSeller } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatEGP, formatMm } from "@/lib/money";
import { SUBMISSION_STEPS } from "@/lib/labels";
import { getI18n } from "@/i18n/server";
import { label } from "@/i18n/label";
import type { Tr } from "@/i18n/config";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/marketplace/status-badge";
import { QualityStars } from "@/components/marketplace/quality-stars";
import { DecisionForm } from "./decision-form";

// Plain-language explanation of each stage, shown to the seller.
const stages = (tr: Tr): Record<string, { title: string; body: string; eta?: string }> => ({
  submitted: {
    title: tr("Waiting for your item", "في انتظار قطعتك"),
    body: tr("We have your details. Bring the item to our studio with your reference number, or wait for us to contact you about pickup.", "وصلتنا بياناتك. أحضر القطعة للاستوديو مع الرقم المرجعي، أو انتظر تواصلنا معك لترتيب الاستلام."),
    eta: tr("Arrange within 7 days", "رتّب التسليم خلال 7 أيام"),
  },
  awaiting_dropoff: { title: tr("Pickup being arranged", "جارٍ ترتيب الاستلام"), body: tr("Our team will call you to confirm a pickup time.", "سيتصل بك فريقنا لتأكيد موعد الاستلام."), eta: tr("Usually 1–2 days", "عادةً خلال يوم أو يومين") },
  received: { title: tr("Item received", "تم استلام القطعة"), body: tr("Your item is logged at our studio and queued for inspection.", "قطعتك مسجلة في الاستوديو وفي انتظار الفحص.") },
  in_authentication: { title: tr("Proof check", "فحص الإثبات"), body: tr("Our team is looking at your receipt, tags or travel papers and the item itself.", "فريقنا يراجع فاتورتك أو التيكت أو أوراق السفر والقطعة نفسها."), eta: tr("Usually 1–2 working days", "عادةً خلال يوم أو يومي عمل") },
  in_quality: { title: tr("Grading and measuring", "التقييم والقياس"), body: tr("We're grading the condition out of 5, measuring it flat in millimetres, noting any flaws and working out a price.", "نقيّم الحالة من 5، ونقيسها مفرودة بالمليمتر، ونسجّل أي عيوب، ونحدد السعر."), eta: tr("Usually 1 working day", "عادةً خلال يوم عمل") },
  in_photography: { title: tr("In the photo studio", "في استوديو التصوير"), body: tr("You approved the price. We're photographing the item, including close-ups of any flaws, and it goes on sale automatically when the photos are done.", "وافقت على السعر. نصوّر القطعة الآن مع صور مقرّبة لأي عيوب، وتُعرض للبيع تلقائياً فور انتهاء التصوير."), eta: tr("Usually 1 working day", "عادةً خلال يوم عمل") },
  assessment_ready: { title: tr("Your decision is needed", "مطلوب قرارك"), body: tr("Our report and recommended price are below. Keep our price or set your own, choose fixed price or auction — then we photograph it and put it on sale. Or decline and we'll return the item.", "تقريرنا والسعر المقترح بالأسفل. اختر سعرنا أو حدّد سعرك، واختر السعر الثابت أو المزاد — ثم نصوّرها ونعرضها للبيع. أو ارفض ونعيد لك القطعة.") },
  accepted: { title: tr("On sale", "معروضة للبيع"), body: tr("Your item is live. We'll notify you when it sells; earnings reach your wallet 72 hours after delivery.", "قطعتك معروضة الآن. سنخبرك عند البيع، وتصل أرباحك لمحفظتك بعد 72 ساعة من التسليم.") },
  return_requested: { title: tr("Return being prepared", "جارٍ تجهيز الإرجاع"), body: tr("We're packing your item to return it. We'll contact you to arrange collection or delivery.", "نغلّف قطعتك لإعادتها، وسنتواصل معك لترتيب الاستلام أو التوصيل.") },
  returned_to_seller: { title: tr("Returned", "أُعيدت"), body: tr("This item has been returned to you.", "تمت إعادة هذه القطعة إليك.") },
});

const REJECTED = ["rejected_counterfeit", "rejected_quality", "rejected_by_seller", "return_requested", "returned_to_seller", "cancelled"];

export default async function SubmissionDetail({ params, searchParams }: PageProps<"/seller/submissions/[id]">) {
  const session = await requireSeller();
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const supabase = await createClient();
  const { tr, t, dl, locale } = await getI18n();
  const { data: s } = await supabase.from("item_submissions").select("*, brand:brands(name), category:categories(name, name_ar)").eq("id", id).eq("seller_id", session.userId).maybeSingle();
  if (!s) notFound();
  const { data: product } = await supabase.from("products").select("*").eq("submission_id", s.id).maybeSingle();

  const [auth, quality, measurements, defects, images] = product
    ? await Promise.all([
        supabase.from("authentication_reports").select("result, confidence, brand_verified, methods").eq("product_id", product.id).eq("is_current", true).maybeSingle(),
        supabase.from("quality_reports").select("*").eq("product_id", product.id).eq("is_current", true).maybeSingle(),
        supabase.from("product_measurements").select("name, value_mm").eq("product_id", product.id),
        supabase.from("product_defects").select("id, location, description, severity").eq("product_id", product.id),
        supabase.from("product_images").select("id, url").eq("product_id", product.id).eq("is_public", true).order("sort_order").limit(6),
      ])
    : [null, null, null, null, null];

  // What the seller sent us: photos/receipt (private bucket → short-lived signed URLs), pickup address, history.
  const mediaPaths = [...(s.seller_photo_paths ?? []), ...(s.purchase_proof_path ? [s.purchase_proof_path] : [])] as string[];
  const [{ data: signed }, { data: pickup }, { data: history }] = await Promise.all([
    mediaPaths.length ? supabase.storage.from("submissions").createSignedUrls(mediaPaths, 600) : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
    s.pickup_address_id
      ? supabase.from("shipping_addresses").select("street, district, zone:delivery_zones(name)").eq("id", s.pickup_address_id).maybeSingle()
      : Promise.resolve({ data: null }),
    product
      ? supabase.from("product_events").select("event_type, created_at").eq("product_id", product.id).order("created_at")
      : Promise.resolve({ data: [] as { event_type: string; created_at: string }[] }),
  ]);
  const urlFor = (path: string) => (signed ?? []).find((x) => x.path === path)?.signedUrl ?? null;
  const photoUrls = (s.seller_photo_paths ?? []).map(urlFor).filter(Boolean) as string[];
  const receiptUrl = s.purchase_proof_path ? urlFor(s.purchase_proof_path) : null;
  const pickupAddr = pickup as { street: string; district: string; zone: { name: string } | null } | null;
  const sold = product && ["reserved", "sold", "delivered"].includes(product.status);
  const stage = sold
    ? product!.status === "delivered"
      ? { title: tr("Sold and delivered", "بيعت وتم تسليمها"), body: tr("The buyer has received your item. Earnings reach your wallet once the 72-hour protection period ends.", "استلم المشتري قطعتك. تصل أرباحك لمحفظتك بعد انتهاء فترة الحماية (72 ساعة).") }
      : { title: tr("Sold", "بيعت"), body: tr("A buyer has paid for your item. We're packing and delivering it now.", "دفع مشترٍ ثمن قطعتك، ونحن نغلّفها ونوصّلها الآن.") }
    : stages(tr)[s.status];
  // Reasons the database writes in English, shown in the reader's language.
  const reasonText = (r: string) => {
    if (r === "Failed authentication") return tr("Failed the proof check", "لم تجتز فحص الإثبات");
    const days = r.match(/^Not sold within (\d+) days$/)?.[1];
    if (days) return tr(`Not sold within ${days} days`, `لم تُبع خلال ${days} يوماً`);
    return r;
  };
  const catName = (() => { const c = s.category as { name: string; name_ar: string | null } | null; return c ? (locale === "ar" && c.name_ar ? c.name_ar : c.name) : null; })();
  const timeline = [
    { label: tr("Submitted", "تم الإرسال"), at: s.created_at as string },
    ...(s.received_at ? [{ label: tr("Received at studio", "استُلمت في الاستوديو"), at: s.received_at as string }] : []),
    ...((history ?? []) as { event_type: string; created_at: string }[])
      .filter((e) => e.event_type !== "received")
      .map((e) => ({ label: label(t, "events", e.event_type), at: e.created_at })),
  ];

  const currentStep = SUBMISSION_STEPS.findIndex((st) => st.statuses.includes(s.status));
  const rejected = REJECTED.includes(s.status);

  return (
    <>
      {isNew && (
        <div className="mb-6 rounded-2xl bg-success/10 p-4 text-sm text-success">
          {tr("Submitted! Reference", "تم الإرسال! الرقم المرجعي")} <strong>{s.code}</strong>.{" "}
          {s.handover_method === "dropoff" ? tr("Bring your item to our studio with this reference.", "أحضر قطعتك للاستوديو مع هذا الرقم.") : tr("We'll contact you to confirm a pickup time.", "سنتواصل معك لتأكيد موعد الاستلام.")}
        </div>
      )}
      <PageHeader title={s.title} description={`${s.code} · ${(s.brand as { name: string } | null)?.name ?? s.claimed_brand ?? ""} · ${catName ?? ""}`} actions={<StatusBadge status={s.status} />} />

      <ol className="mb-8 grid gap-3 sm:grid-cols-7">
        {SUBMISSION_STEPS.map((st, i) => {
          const done = !rejected && (i < currentStep || s.status === "accepted");
          const now = !rejected && i === currentStep && s.status !== "accepted";
          return (
            <li key={st.key} className="flex items-center gap-2 text-xs sm:flex-col sm:items-start">
              {done ? <CheckCircle2 className="size-5 text-success" /> : now ? <CircleDot className="size-5 text-gold" /> : <Circle className="size-5 text-muted-foreground" />}
              <span className={done || now ? "font-medium" : "text-muted-foreground"}>{label(t, "submissionSteps", st.key)}</span>
            </li>
          );
        })}
      </ol>

      {rejected && (
        <div className="mb-8 flex gap-3 rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <XCircle className="size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-medium">{label(t, "status", s.status)}</p>
            {s.rejection_reason && <p className="text-muted-foreground">{reasonText(s.rejection_reason)}</p>}
            <p className="mt-1 text-muted-foreground">{tr("We\u2019ll contact you to arrange the return of your item.", "سنتواصل معك لترتيب إعادة قطعتك.")}</p>
          </div>
        </div>
      )}

      {stage && !rejected && (
        <div className="mb-8 rounded-2xl border p-5">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{tr("Where it is now", "أين هي الآن")}</p>
          <p className="mt-2 text-lg font-semibold">{stage.title}</p>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{stage.body}</p>
          {stage.eta && <p className="mt-3 text-xs font-medium">{stage.eta}</p>}
        </div>
      )}

      <section className="mb-8 grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="rounded-2xl border p-5">
          <h2 className="font-semibold">{tr("What you submitted", "ما أرسلته")}</h2>
          <dl className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            {(
              [
                [tr("Reference", "الرقم المرجعي"), <span key="c" className="font-mono">{s.code}</span>],
                [tr("Submitted", "تاريخ الإرسال"), new Date(s.created_at).toLocaleString(dl, { dateStyle: "medium", timeStyle: "short" })],
                [tr("Item", "القطعة"), s.title],
                [tr("Brand", "الماركة"), (s.brand as unknown as { name: string } | null)?.name ?? s.claimed_brand ?? "—"],
                [tr("Category", "الفئة"), catName ?? "—"],
                [tr("Size on label", "المقاس المكتوب"), s.size_label ?? "—"],
                [tr("Price you hoped for", "السعر المأمول"), s.expected_price ? formatEGP(s.expected_price) : tr("Not given", "لم يُحدد")],
                [
                  tr("Hand-over", "التسليم"),
                  s.handover_method === "pickup"
                    ? `${tr("Pickup", "استلام")}${pickupAddr ? ` ${tr("from", "من")} ${pickupAddr.street}, ${pickupAddr.district}${pickupAddr.zone ? `, ${pickupAddr.zone.name}` : ""}` : ""}`
                    : tr("Drop-off at our studio", "تسليم في الاستوديو"),
                ],
                [tr("Proof of purchase", "إثبات الشراء"), receiptUrl ? <a key="r" href={receiptUrl} target="_blank" rel="noreferrer" className="underline">{tr("View receipt", "عرض الفاتورة")}</a> : tr("Not provided", "غير مرفق")],
              ] as [string, React.ReactNode][]
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 border-t pt-4">
            <p className="text-xs text-muted-foreground">{tr("Your description", "وصفك")}</p>
            <p dir="auto" className="mt-1 whitespace-pre-line text-sm">{s.seller_description || tr("No description provided.", "لا يوجد وصف.")}</p>
          </div>
          {photoUrls.length > 0 && (
            <div className="mt-5 border-t pt-4">
              <p className="text-xs text-muted-foreground">{tr("Your photos", "صورك")}</p>
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {photoUrls.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt={tr("Your photo", "صورتك")} className="size-full object-cover" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
        <aside className="rounded-2xl border p-5">
          <h2 className="font-semibold">{tr("History", "السجل")}</h2>
          <ol className="mt-4 space-y-3 border-s ps-4 text-sm">
            {timeline.map((ev, i) => (
              <li key={i} className="relative">
                <span className="absolute -start-[21px] top-1.5 size-2 rounded-full bg-foreground" />
                <p className="font-medium">{ev.label}</p>
                <p className="text-xs text-muted-foreground">{new Date(ev.at).toLocaleString(dl, { dateStyle: "medium", timeStyle: "short" })}</p>
              </li>
            ))}
          </ol>
        </aside>
      </section>

      {product && (auth?.data || quality?.data) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border p-5">
            <h2 className="font-semibold">{tr("Our assessment", "تقييمنا")}</h2>
            {auth?.data && (
              <p className="flex items-center gap-2 text-sm">
                <ShieldCheck className="size-4 text-success" /> {tr("Proof check:", "فحص الإثبات:")} <strong className="capitalize">{label(t, "status", auth.data.result)}</strong> ({auth.data.confidence}% {tr("confidence", "ثقة")})
              </p>
            )}
            {quality?.data && (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-muted-foreground">{tr("Quality", "الجودة")}</dt><dd><QualityStars score={Number(quality.data.quality_score)} /></dd></div>
                <div><dt className="text-xs text-muted-foreground">{tr("Condition", "الحالة")}</dt><dd className="font-medium">{label(t, "condition", quality.data.condition_grade)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{tr("Material", "الخامة")}</dt><dd className="font-medium">{quality.data.material ?? "—"}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{tr("Fit", "القَصّة")}</dt><dd className="font-medium">{quality.data.fit ? label(t, "fit", quality.data.fit) : "—"}</dd></div>
                <div className="col-span-2"><dt className="text-xs text-muted-foreground">{tr("Summary", "الملخص")}</dt><dd dir="auto">{quality.data.condition_summary}</dd></div>
              </dl>
            )}
            {!!measurements?.data?.length && (
              <table className="w-full text-sm">
                <tbody>
                  {measurements.data.map((m) => (
                    <tr key={m.name} className="border-b last:border-0">
                      <td className="py-1.5 text-muted-foreground">{label(t, "measurement", m.name)}</td>
                      <td className="py-1.5 text-end tabular-nums">{formatMm(m.value_mm)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!!defects?.data?.length && (
              <ul className="space-y-1 text-sm">
                {defects.data.map((d) => <li key={d.id}>• <strong>{d.location}</strong>: {d.description} <span className="text-muted-foreground">({label(t, "status", d.severity)})</span></li>)}
              </ul>
            )}
          </section>
          <section className="space-y-4">
            {!!images?.data?.length && (
              <div className="grid grid-cols-3 gap-2">
                {images.data.map((img) => (
                  <div key={img.id} className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                    <Image src={img.url} alt="" fill sizes="150px" className="object-cover" />
                  </div>
                ))}
              </div>
            )}
            {quality?.data && (
              <div className="rounded-2xl bg-muted/50 p-5">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">{tr("Recommended price", "السعر المقترح")}</p>
                <p className="text-3xl font-semibold tabular-nums">{formatEGP(quality.data.recommended_price)}</p>
                {quality.data.price_rationale && <p className="mt-1 text-sm text-muted-foreground">{quality.data.price_rationale}</p>}
                {s.expected_price && <p className="mt-2 text-xs text-muted-foreground">{tr("You hoped for", "السعر الذي تمنيته")} {formatEGP(s.expected_price)}</p>}
              </div>
            )}
          </section>
        </div>
      )}

      {s.status === "assessment_ready" && product?.recommended_price && (
        <section className="mt-8 rounded-2xl border-2 border-foreground p-6">
          <h2 className="mb-4 text-lg font-semibold">{tr("Your decision", "قرارك")}</h2>
          <DecisionForm submissionId={s.id} recommended={product.recommended_price} hoped={s.expected_price} />
        </section>
      )}

      {s.status === "in_photography" && s.chosen_listing_type && (
        <p className="mt-8 rounded-2xl bg-muted/50 p-4 text-sm">
          {s.chosen_listing_type === "auction"
            ? tr(`Your choice: ${s.auction_duration_days / 7}-week auction starting at ${formatEGP(s.auction_start_price)}. It starts as soon as the photos are done.`,
                 `اختيارك: مزاد لمدة ${s.auction_duration_days / 7} أسبوع يبدأ من ${formatEGP(s.auction_start_price)}. يبدأ فور انتهاء التصوير.`)
            : tr(`Your choice: fixed price of ${formatEGP(s.listing_price ?? product?.recommended_price)}. It goes on sale as soon as the photos are done.`,
                 `اختيارك: سعر ثابت ${formatEGP(s.listing_price ?? product?.recommended_price)}. تُعرض للبيع فور انتهاء التصوير.`)}
        </p>
      )}

      {s.status === "accepted" && product && (
        <p className="mt-8 text-sm">
          {tr("Your item is live:", "قطعتك معروضة الآن:")} <Link className="font-medium underline" href={`/products/${product.slug}`}>{tr("view listing", "عرض الصفحة")}</Link>
          {product.sale_ends_at && ["listed", "in_auction"].includes(product.status) && (
            <span className="mt-1 block text-muted-foreground">
              {tr("On sale until", "معروضة حتى")} {new Date(product.sale_ends_at).toLocaleDateString(dl, { day: "numeric", month: "long", year: "numeric" })}.{" "}
              {tr("If it hasn't sold by then, we'll contact you to return it.", "إن لم تُبع حتى ذلك الوقت، سنتواصل معك لإعادتها.")}
            </span>
          )}
        </p>
      )}
    </>
  );
}
