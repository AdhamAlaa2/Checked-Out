import type { ProofLevel } from "@/lib/types";

/** Gift-ready = new or like new, with tags or a receipt. Mirrors public.is_gift_ready. Safe on server and client. */
export function isGiftReady(p: { condition_grade: string | null; proof_level: ProofLevel | null | undefined }) {
  return (p.condition_grade === "new_with_tags" || p.condition_grade === "like_new") && !!p.proof_level && p.proof_level !== "none";
}
