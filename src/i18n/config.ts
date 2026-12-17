export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "lang";
export const isLocale = (v: unknown): v is Locale => v === "en" || v === "ar";
export const dirOf = (l: Locale) => (l === "ar" ? "rtl" : "ltr");

/** Replace {name} placeholders: fmt("Hi {name}", { name: "Sara" }) */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Pick the string for the current language: tr("Orders", "الطلبات"). For page-specific copy. */
export type Tr = (en: string, ar: string) => string;
export const makeTr = (l: Locale): Tr => (en, ar) => (l === "ar" ? ar : en);

/** Intl locale for dates: Arabic month names with Latin digits (as used across Egyptian retail). */
export const dateLocale = (l: Locale) => (l === "ar" ? "ar-EG-u-nu-latn" : "en-GB");
