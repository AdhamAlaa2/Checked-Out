/** All money is stored as integer piasters (1 EGP = 100 piasters). */
const egp = new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 });
const egpPrecise = new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP", minimumFractionDigits: 2 });

export function formatEGP(piasters: number | null | undefined, precise = false): string {
  if (piasters == null) return "—";
  const value = piasters / 100;
  return precise || !Number.isInteger(value) ? egpPrecise.format(value) : egp.format(value);
}

/** Parse a user-entered EGP amount ("1,250.50") into piasters. Returns null if invalid. */
export function toPiasters(input: FormDataEntryValue | string | number | null | undefined): number | null {
  if (input == null || input === "") return null;
  const n = typeof input === "number" ? input : Number(String(input).replace(/[,\s]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

export function bpsOf(amount: number, bps: number): number {
  return Math.round((amount * bps) / 10000);
}

// Wrapped in Unicode LTR isolates so "500 mm" doesn't flip to "mm 500" inside Arabic text.
export function formatMm(mm: number): string {
  return `\u2066${mm.toLocaleString("en")} mm\u2069`;
}

export function mmToCm(mm: number): string {
  return `\u2066${(mm / 10).toFixed(1)} cm\u2069`;
}
