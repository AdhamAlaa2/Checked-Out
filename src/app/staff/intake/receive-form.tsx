"use client";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { receiveSubmission } from "@/lib/actions/staff";

export function ReceiveForm({ defaultCode = "" }: { defaultCode?: string }) {
  return (
    <ActionForm action={receiveSubmission} resetOnSuccess className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <label className="grid flex-1 gap-1.5 text-sm">Submission reference
        <Input name="code" placeholder="SUB-XXXXXXXX" defaultValue={defaultCode} className="font-mono uppercase" required autoFocus />
      </label>
      <label className="grid gap-1.5 text-sm sm:w-48">Storage location
        <Input name="location" placeholder="WH1-A-01" className="font-mono uppercase" />
      </label>
      <SubmitButton>Receive item</SubmitButton>
    </ActionForm>
  );
}
