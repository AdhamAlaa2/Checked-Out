"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck, Banknote, BarChart3, Boxes, Camera, ClipboardList, Gavel, LayoutGrid, LifeBuoy, Package,
  Ruler, Settings, ShieldAlert, ShieldCheck, Truck, Undo2, Users, Wallet, Warehouse,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = {
  BadgeCheck, Banknote, BarChart3, Boxes, Camera, ClipboardList, Gavel, LayoutGrid, LifeBuoy, Package,
  Ruler, Settings, ShieldAlert, ShieldCheck, Truck, Undo2, Users, Wallet, Warehouse,
};
export type WorkspaceIcon = keyof typeof ICONS;
export interface WorkspaceItem { href: string; label: string; icon: WorkspaceIcon; count?: number; exact?: boolean }
export interface WorkspaceGroup { label: string; items: WorkspaceItem[] }

export function WorkspaceNav({ groups }: { groups: WorkspaceGroup[] }) {
  const path = usePathname();
  const active = (i: WorkspaceItem) => (i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`));
  const all = groups.flatMap((g) => g.items);

  return (
    <>
      {/* phone / tablet: horizontal strip */}
      <nav className="flex gap-1.5 overflow-x-auto border-b bg-background px-4 py-2 lg:hidden" aria-label="Workspace">
        {all.map((i) => {
          const Icon = ICONS[i.icon];
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={active(i) ? "page" : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-sm",
                active(i) ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {i.label}
              {!!i.count && <span className="rounded bg-gold/25 px-1.5 text-xs font-semibold tabular-nums text-foreground">{i.count}</span>}
            </Link>
          );
        })}
      </nav>

      {/* desktop: grouped sidebar */}
      <nav className="hidden w-60 shrink-0 flex-col gap-6 border-e bg-sidebar px-3 py-6 lg:flex" aria-label="Workspace">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map((i) => {
                const Icon = ICONS[i.icon];
                const on = active(i);
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                        on ? "bg-foreground text-background" : "text-foreground/80 hover:bg-muted",
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      <span className="flex-1">{i.label}</span>
                      {!!i.count && (
                        <span className={cn("rounded px-1.5 text-xs font-semibold tabular-nums", on ? "bg-background/20" : "bg-gold/25")}>
                          {i.count}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}
