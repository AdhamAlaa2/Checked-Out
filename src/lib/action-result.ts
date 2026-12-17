export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** extra values for the UI, e.g. which email needs confirming */
  data?: Record<string, string>;
} | null;

/** Turn a Postgres / Supabase error into a message that is safe to show users. */
export function friendlyError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return "Something went wrong. Please try again.";
  const msg = error.message ?? "";
  // Our SQL functions raise human-readable messages; pass them through, but
  // never leak constraint/relation names from unexpected errors.
  if (/violates|relation|column|syntax|permission denied for/i.test(msg)) {
    return "We could not complete that request. Please try again or contact support.";
  }
  return msg.replace(/^ERROR:\s*/, "") || "Something went wrong. Please try again.";
}
