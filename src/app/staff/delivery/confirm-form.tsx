"use client";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { confirmDelivery } from "@/lib/actions/staff";
import { formatEGP } from "@/lib/money";

export function ConfirmDeliveryForm({ orderId, cashDue }: { orderId: string; cashDue: number | null }) {
  return (
    <ActionForm action={confirmDelivery} className="flex flex-wrap items-end gap-2 space-y-0">
      <input type="hidden" name="orderId" value={orderId} />
      <label className="grid gap-1 text-xs">Customer code
        <Input name="otp" inputMode="numeric" pattern="\d{4}" maxLength={4} className="w-24 text-center font-mono text-lg tracking-widest" required />
      </label>
      {cashDue !== null && (
        <label className="flex h-9 items-center gap-2 rounded-lg border px-3 text-sm">
          <input type="checkbox" name="cash" value="1" required /> Collected {formatEGP(cashDue)} cash
        </label>
      )}
      <SubmitButton>Confirm</SubmitButton>
    </ActionForm>
  );
}
