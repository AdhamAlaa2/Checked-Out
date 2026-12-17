"use client";
import { useTransition } from "react";
import { setLocale } from "@/lib/actions/locale";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** EN | عربي segmented pill; the choice is remembered. */
/** `compact`: one small pill showing the other language, for the phone header. */
export function LanguageSwitch({ className, tone = "default", compact = false }: { className?: string; tone?: "default" | "inverse"; compact?: boolean }) {
  const { locale } = useI18n();
  const [pending, start] = useTransition();
  const next = locale === "ar" ? "en" : "ar";
  const inverse = tone === "inverse";
  const options = [
    { value: "en", text: "EN", lang: "en" },
    { value: "ar", text: "عربي", lang: "ar" },
  ] as const;

  if (compact) {
    return (
      <form action={(fd) => start(() => setLocale(fd))} className={className}>
        <input type="hidden" name="locale" value={next} />
        <button
          type="submit"
          disabled={pending}
          lang={next}
          aria-label={next === "ar" ? "التبديل إلى العربية" : "Switch to English"}
          className={cn(
            "inline-flex h-9 min-w-9 items-center justify-center rounded-full px-2.5 text-xs font-bold transition-colors disabled:opacity-60",
            inverse ? "bg-background/15 text-background" : "bg-muted text-foreground hover:bg-foreground hover:text-background",
          )}
        >
          {next === "ar" ? "ع" : "EN"}
        </button>
      </form>
    );
  }

  return (
    <form action={(fd) => start(() => setLocale(fd))} className={className}>
      <input type="hidden" name="locale" value={next} />
      <div
        dir="ltr"
        className={cn(
          "inline-flex h-9 items-stretch gap-0.5 rounded-full p-0.5 text-sm font-semibold",
          inverse ? "bg-background/15" : "bg-muted",
          pending && "opacity-60",
        )}
      >
        {options.map((o) => {
          const active = o.value === locale;
          return (
            <button
              key={o.value}
              type={active ? "button" : "submit"}
              disabled={pending}
              lang={o.lang}
              aria-pressed={active}
              aria-label={o.value === "ar" ? "العربية" : "English"}
              className={cn(
                "rounded-full px-3 transition-colors",
                o.value === "ar" && "font-[family-name:var(--font-arabic)]",
                active
                  ? inverse ? "bg-background text-foreground" : "bg-card text-foreground shadow-sm"
                  : inverse ? "text-background/80 hover:text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.text}
            </button>
          );
        })}
      </div>
    </form>
  );
}
