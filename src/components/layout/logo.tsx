"use client";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** Wordmark "checkedout", with "out" in the brand blue. `size="xl"` is the big footer version. */
export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "xl" }) {
  const { t } = useI18n();
  return (
    <Link
      href="/"
      className={cn(
        "keep-tracking inline-flex whitespace-nowrap font-extrabold leading-none tracking-[-0.04em]",
        size === "xl" ? "text-5xl sm:text-7xl" : "text-xl sm:text-[1.4rem]",
        className,
      )}
      aria-label={t.common.homeAria}
      dir="ltr"
      lang="en"
    >
      checked<span className="text-primary">out</span>
    </Link>
  );
}
