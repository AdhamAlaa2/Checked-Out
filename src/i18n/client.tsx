"use client";
import { createContext, useContext } from "react";
import { dateLocale, makeTr, type Locale } from "./config";
import { translateMessage } from "./messages";
import type { Dict } from "./dictionaries/en";

const I18nContext = createContext<{ locale: Locale; t: Dict } | null>(null);

export function I18nProvider({ locale, dict, children }: { locale: Locale; dict: Dict; children: React.ReactNode }) {
  return <I18nContext.Provider value={{ locale, t: dict }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return {
    ...ctx,
    tr: makeTr(ctx.locale),
    dl: dateLocale(ctx.locale),
    /** Translate a server-action message for display. */
    m: (message: string | undefined | null) => translateMessage(ctx.locale, message),
  };
}
