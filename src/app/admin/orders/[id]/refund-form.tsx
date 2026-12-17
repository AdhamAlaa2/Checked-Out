"use client";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { issueRefund } from "@/lib/actions/admin";

export function RefundForm({ orderId }: { orderId: string }) {
  return (
    <ActionForm action={issueRefund} className="grid gap-3">
      <input type="hidden" name="orderId" value={orderId} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="full" value="1" /> Full refund (cancels order, returns item to inventory)</label>
      <label className="grid gap-1 text-sm">Partial amount (EGP)<Input name="amount" inputMode="decimal" placeholder="e.g. 150" /></label>
      <label className="grid gap-1 text-sm">Refund to
        <NativeSelect name="destination"><option value="wallet">Wallet (instant)</option><option value="original_method">Original payment method (3–10 days)</option></NativeSelect>
      </label>
      <label className="grid gap-1 text-sm">Reason<Input name="reason" required minLength={5} /></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="not_as_described" value="1" className="mt-1" />
        <span>Item was fake or not as described <span className="block text-muted-foreground">Counts as a problem on the seller&apos;s rating. Leave unticked for size or change-of-mind returns.</span></span></label>
      <SubmitButton variant="destructive">Issue refund</SubmitButton>
    </ActionForm>
  );
}
