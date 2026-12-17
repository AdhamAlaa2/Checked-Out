"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck, Banknote, BarChart3, Bell, Boxes, Camera, ClipboardList, CreditCard, Gavel, Heart, Home,
  LifeBuoy, MapPin, Package, PackagePlus, Ruler, Settings, ShieldAlert, ShieldCheck, ShoppingBag, Tag,
  Truck, Undo2, User, Users, Wallet, Warehouse,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = {
  BadgeCheck, Banknote, BarChart3, Bell, Boxes, Camera, ClipboardList, CreditCard, Gavel, Heart, Home,
  LifeBuoy, MapPin, Package, PackagePlus, Ruler, Settings, ShieldAlert, ShieldCheck, ShoppingBag, Tag,
  Truck, Undo2, User, Users, Wallet, Warehouse,
};
export type IconName = keyof typeof ICONS;
export interface NavItem { href: string; label: string; icon: IconName; exact?: boolean }

export function DashboardNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const isActive = (i: NavItem) => (i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`));
  return (
    <>
      {/* mobile: horizontal pills */}
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:hidden" aria-label="Section">
        {items.map((i) => {
          const Icon = ICONS[i.icon];
          return (
            <Link
              key={i.href}
              href={i.href}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
                isActive(i) ? "border-foreground bg-foreground text-background" : "text-muted-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {i.label}
            </Link>
          );
        })}
      </nav>
      {/* desktop: sidebar */}
      <nav className="hidden flex-col gap-0.5 lg:flex" aria-label="Section">
        {items.map((i) => {
          const Icon = ICONS[i.icon];
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={isActive(i) ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                isActive(i) ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {i.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
