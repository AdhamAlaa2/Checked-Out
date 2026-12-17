import Link from "next/link";
import { requireSeller } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getTaxonomy } from "@/lib/queries";
import { PageHeader } from "@/components/layout/page-header";
import { SubmitForm } from "./submit-form";

export default async function SubmitPage() {
  const session = await requireSeller("/seller/submit");
  const { tr } = await getI18n();
  if (!session.hasActiveSubscription) {
    return (
      <>
        <PageHeader title={tr("Submit an item", "أرسل قطعة")} />
        <p className="rounded-2xl border p-6 text-sm">{tr("Your membership is inactive.", "اشتراكك غير نشط.")} <Link href="/seller/subscription" className="font-medium underline">{tr("Renew it", "جدّده")}</Link> {tr("to submit items.", "لإرسال القطع.")}</p>
      </>
    );
  }
  const supabase = await createClient();
  const [{ brands, categories }, { data: addresses }] = await Promise.all([
    getTaxonomy(),
    supabase.from("shipping_addresses").select("id, street, district").eq("user_id", session.userId),
  ]);
  return (
    <>
      <PageHeader title={tr("Submit an item", "أرسل قطعة")} description={tr("Tell us what you're sending. The final details come from our inspection.", "أخبرنا بما سترسله. التفاصيل النهائية تأتي من فحصنا.")} />
      <SubmitForm userId={session.userId} brands={brands} categories={categories} addresses={addresses ?? []} />
    </>
  );
}
