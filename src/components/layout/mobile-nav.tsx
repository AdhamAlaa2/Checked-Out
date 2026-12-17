"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, Search } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useI18n } from "@/i18n/client";
import { LanguageSwitch } from "./language-switch";

export function MobileNav({ links }: { links: { href: string; label: string }[] }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-muted md:hidden" aria-label={t.common.openMenu}>
        <Menu className="size-5" />
      </SheetTrigger>
      <SheetContent side={locale === "ar" ? "right" : "left"} className="w-72">
        <SheetHeader>
          <SheetTitle>{t.common.menu}</SheetTitle>
        </SheetHeader>
        {/* the phone header has no search icon, so search lives at the top of the menu */}
        <form action="/shop" role="search" className="px-4" onSubmit={() => setOpen(false)}>
          <label className="relative block">
            <span className="sr-only">{t.common.search}</span>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input name="q" placeholder={t.common.searchPlaceholder} className="h-10 w-full rounded-full border bg-muted/50 ps-9 pe-3 text-sm outline-none focus:border-ring focus:bg-background" />
          </label>
        </form>
        <nav className="flex flex-col px-4">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="border-b py-3 text-base">
              {l.label}
            </Link>
          ))}
        </nav>
        <LanguageSwitch className="px-2 pt-2" />
      </SheetContent>
    </Sheet>
  );
}
