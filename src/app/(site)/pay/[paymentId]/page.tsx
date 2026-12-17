import { notFound, redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { CreditCard } from "lucide-react";
import { env } from "@/lib/env";
import { requireSession } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatEGP } from "@/lib/money";
import { getPaymentProvider } from "@/lib/payments";
import { signMockPayload } from "@/lib/payments/mock";
import { processPaymentEvent } from "@/lib/payments/process-event";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { label } from "@/i18n/label";

/**
 * Test-mode hosted payment page (PAYMENTS_PROVIDER=mock only). It signs an
 * event exactly like a gateway and pushes it through the same verification
 * + processing path as a real webhook.
 */
const RETURN: Record<string, (p: { order_id: string | null }) => string> = {
  order: (p) => `/account/orders/${p.order_id}?placed=1`,
  auction_delivery: (p) => `/account/orders/${p.order_id}`,
  subscription: () => "/seller/subscription?paid=1",
  wallet_topup: () => "/account/wallet?topup=1",
};

async function simulate(formData: FormData) {
  "use server";
  if (env().PAYMENTS_PROVIDER !== "mock") notFound();
  const session = await requireSession();
  const paymentId = String(formData.get("paymentId"));
  const success = formData.get("outcome") === "success";
  const admin = createAdminClient();
  const { data: payment } = await admin.from("payments").select("id, user_id, amount, purpose, order_id").eq("id", paymentId).single();
  if (!payment || payment.user_id !== session.userId) notFound();

  const body = JSON.stringify({ id: randomUUID(), paymentId, success, amount: payment.amount });
  const headers = new Headers({ "x-mock-signature": signMockPayload(body, env().PAYMENTS_WEBHOOK_SECRET) });
  const event = await getPaymentProvider("mock").verifyWebhook({ headers, rawBody: body, url: new URL("http://mock") });
  await processPaymentEvent("mock", event);
  redirect(success ? RETURN[payment.purpose](payment) : `/pay/${paymentId}?declined=1`);
}

export default async function MockPayPage({ params, searchParams }: PageProps<"/pay/[paymentId]">) {
  if (env().PAYMENTS_PROVIDER !== "mock") notFound();
  const session = await requireSession();
  const { paymentId } = await params;
  const { declined } = await searchParams;
  const { tr, t } = await getI18n();
  const { data: payment } = await createAdminClient().from("payments").select("id, user_id, amount, purpose, status").eq("id", paymentId).maybeSingle();
  if (!payment || payment.user_id !== session.userId) notFound();

  return (
    <div className="container-page flex max-w-md flex-col items-center py-20 text-center">
      <CreditCard className="size-10" />
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{tr("Test payment gateway", "بوابة دفع تجريبية")}</p>
      <h1 className="mt-2 text-3xl font-semibold tabular-nums">{formatEGP(payment.amount, true)}</h1>
      <p className="mt-1 text-sm text-muted-foreground capitalize">{label(t, "status", payment.purpose)} · {label(t, "status", payment.status)}</p>
      {declined && <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{tr("Payment declined. Try again.", "تم رفض الدفع. حاول مرة أخرى.")}</p>}
      {payment.status !== "captured" && (
        <form action={simulate} className="mt-8 grid w-full gap-2">
          <input type="hidden" name="paymentId" value={payment.id} />
          <Button type="submit" name="outcome" value="success" size="lg" className="h-12">{tr("Approve test payment", "وافق على الدفع التجريبي")}</Button>
          <Button type="submit" name="outcome" value="fail" size="lg" variant="outline" className="h-12">{tr("Decline", "رفض")}</Button>
        </form>
      )}
      <p className="mt-6 text-xs text-muted-foreground">{tr("In production this page is replaced by Paymob&apos;s hosted checkout.", "في التشغيل الفعلي تُستبدل هذه الصفحة بصفحة الدفع الخاصة بـ Paymob.")}</p>
    </div>
  );
}
