"use client";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/lib/action-result";
import { cn } from "@/lib/utils";
import { usePreserveFormOnError } from "@/hooks/use-preserve-form";
import { useI18n } from "@/i18n/client";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Progressive-enhancement form for server actions: works without JS, shows
 * inline + toast feedback with JS, optionally resets on success.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  successToast = true,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  successToast?: boolean;
}) {
  const { m } = useI18n();
  const [state, formAction] = useActionState(action, null);
  const { formRef: ref, capture } = usePreserveFormOnError(state);

  useEffect(() => {
    if (!state?.message) return;
    if (state.ok) {
      if (successToast) toast.success(m(state.message));
      if (resetOnSuccess) ref.current?.reset();
    } else {
      toast.error(m(state.message));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run for a new result
  }, [state, resetOnSuccess, successToast, ref]);

  return (
    <form ref={ref} action={formAction} onSubmit={capture} className={cn("space-y-4", className)}>
      {children}
      {state && !state.ok && state.message && (
        <p role="alert" className="text-sm text-destructive">
          {m(state.message)}
        </p>
      )}
    </form>
  );
}

export function FieldError({ state, name }: { state: ActionState; name: string }) {
  const { m } = useI18n();
  const errs = state?.fieldErrors?.[name];
  if (!errs?.length) return null;
  return <p className="text-xs text-destructive">{m(errs[0])}</p>;
}
