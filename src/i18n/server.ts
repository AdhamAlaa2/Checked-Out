import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, dateLocale, isLocale, makeTr, type Locale } from "./config";
import { en, type Dict } from "./dictionaries/en";
import { ar } from "./dictionaries/ar";

/** The visitor's language: their saved choice, otherwise their browser language. */
export const getLocale = cache(async (): Promise<Locale> => {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^ar\b/i.test(accept.trim()) ? "ar" : DEFAULT_LOCALE;
});

export async function getDict(): Promise<Dict> {
  return (await getLocale()) === "ar" ? ar : en;
}

/** Server helpers for page copy: `const { tr, locale, dl } = await getI18n()`. */
export async function getI18n() {
  const locale = await getLocale();
  return { locale, t: locale === "ar" ? ar : en, tr: makeTr(locale), dl: dateLocale(locale) };
}
