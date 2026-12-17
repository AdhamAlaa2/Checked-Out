import type { Dict } from "./dictionaries/en";
import { humanize } from "@/lib/labels";

/** Translated label for a status / condition / fit / measurement key, with a readable fallback. */
export function label(t: Dict, group: keyof Dict["labels"], key: string | null | undefined): string {
  if (!key) return "—";
  return (t.labels[group] as Record<string, string>)[key] ?? humanize(key);
}
