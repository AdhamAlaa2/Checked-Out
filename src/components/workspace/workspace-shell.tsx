import Link from "next/link";
import { ArrowUpRight, LogOut, Search } from "lucide-react";
import { hasRole, type Session } from "@/lib/auth";
import type { AppRole } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";
import { humanize } from "@/lib/labels";
import { WorkspaceNav, type WorkspaceGroup } from "./workspace-nav";
import { I18nProvider } from "@/i18n/client";
import { en } from "@/i18n/dictionaries/en";

async function queueCounts() {
  const supabase = await createClient();
  const open = ["queued", "in_progress"];
  const q = (type: string) => supabase.from("staff_tasks").select("id", { count: "exact", head: true }).eq("type", type).in("status", open);
  const [intake, auth, quality, photo, packing, delivery, tickets] = await Promise.all([
    q("intake"), q("authentication"), q("quality"), q("photography"), q("packing"), q("delivery"),
    supabase.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "pending_internal"]),
  ]);
  return {
    intake: intake.count ?? 0, auth: auth.count ?? 0, quality: quality.count ?? 0, photo: photo.count ?? 0,
    packing: packing.count ?? 0, delivery: delivery.count ?? 0, tickets: tickets.count ?? 0,
  };
}

/**
 * The staff & admin workspace: no store header/footer, a dark tool bar with
 * code lookup, and a sidebar grouped by job with live queue counts.
 */
export async function WorkspaceShell({ session, children }: { session: Session; children: React.ReactNode }) {
  const c = await queueCounts();
  const can = (...r: AppRole[]) => hasRole(session, ...r);

  const groups: WorkspaceGroup[] = [
    { label: "My work", items: [{ href: "/staff", label: "Today", icon: "LayoutGrid", exact: true }] },
  ];
  const inspection = [
    can("warehouse") && { href: "/staff/intake", label: "Intake", icon: "Boxes" as const, count: c.intake },
    can("authenticator") && { href: "/staff/authentication", label: "Authentication", icon: "ShieldCheck" as const, count: c.auth },
    can("quality_inspector") && { href: "/staff/quality", label: "Quality & measure", icon: "Ruler" as const, count: c.quality },
    can("photographer") && { href: "/staff/photography", label: "Photography", icon: "Camera" as const, count: c.photo },
  ].filter(Boolean) as WorkspaceGroup["items"];
  if (inspection.length) groups.push({ label: "Inspection", items: inspection });
  const fulfil = [
    can("warehouse") && { href: "/staff/warehouse", label: "Packing", icon: "Warehouse" as const, count: c.packing },
    can("delivery") && { href: "/staff/delivery", label: "Delivery", icon: "Truck" as const, count: c.delivery },
  ].filter(Boolean) as WorkspaceGroup["items"];
  if (fulfil.length) groups.push({ label: "Fulfilment", items: fulfil });
  if (can("support")) groups.push({ label: "Customers", items: [{ href: "/staff/support", label: "Support tickets", icon: "LifeBuoy", count: c.tickets }] });

  const manage = [
    can("admin") && { href: "/admin", label: "Analytics", icon: "BarChart3" as const, exact: true },
    can("admin") && { href: "/admin/submissions", label: "Pipeline", icon: "ClipboardList" as const },
    can("admin", "support", "finance") && { href: "/admin/orders", label: "Orders", icon: "Package" as const },
    can("admin", "support", "finance") && { href: "/admin/refunds", label: "Refunds", icon: "Undo2" as const },
    can("finance") && { href: "/admin/payouts", label: "Payouts", icon: "Banknote" as const },
    can("finance") && { href: "/admin/finance", label: "Finance", icon: "Wallet" as const },
    can("admin", "support") && { href: "/admin/users", label: "Users & KYC", icon: "Users" as const },
    can("admin") && { href: "/admin/auctions", label: "Auctions", icon: "Gavel" as const },
    can("admin") && { href: "/admin/fraud", label: "Fraud", icon: "ShieldAlert" as const },
    can("admin") && { href: "/admin/staff", label: "Staff", icon: "BadgeCheck" as const },
    can("admin") && { href: "/admin/inventory", label: "Inventory", icon: "Warehouse" as const },
    can("admin") && { href: "/admin/settings", label: "Settings", icon: "Settings" as const },
  ].filter(Boolean) as WorkspaceGroup["items"];
  if (manage.length) groups.push({ label: "Management", items: manage });

  const staffRoles = session.roles.filter((r) => r !== "buyer" && r !== "seller");

  return (
    <I18nProvider locale="en" dict={en}>
    <div lang="en" dir="ltr" className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-40 bg-foreground text-background">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:h-14 sm:flex-nowrap sm:py-0 lg:px-6">
          <Link href="/staff" className="flex shrink-0 items-baseline gap-2">
            <span className="text-xs font-semibold tracking-[0.12em] sm:text-sm sm:tracking-[0.18em]">CHECKED OUT</span>
            <span className="hidden font-mono text-[11px] uppercase tracking-widest text-background/60 sm:inline">Workspace</span>
          </Link>
          <form action="/staff/go" className="order-last w-full sm:order-none sm:ms-6 sm:max-w-xs" role="search">
            <label className="relative block">
              <span className="sr-only">Find by code</span>
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-background/50" aria-hidden />
              <input
                name="find"
                placeholder="SUB- / CO- / ORD- / TKT- code"
                autoComplete="off"
                className="h-9 w-full rounded-md bg-background/10 ps-9 pe-3 font-mono text-sm uppercase text-background placeholder:normal-case placeholder:text-background/50 outline-none focus:bg-background/15"
              />
            </label>
          </form>
          <div className="ms-auto flex min-w-0 items-center gap-2 text-sm sm:gap-4">
            <span className="truncate text-background/60" title={staffRoles.map(humanize).join(", ")}>
              <span className="font-medium text-background">{session.profile?.full_name?.split(" ")[0]}</span> / {staffRoles.includes("admin") ? "Admin" : humanize(staffRoles[0] ?? "staff")}
              {staffRoles.length > 1 && !staffRoles.includes("admin") ? ` +${staffRoles.length - 1}` : ""}
            </span>
            <Link href="/" className="inline-flex shrink-0 items-center gap-1 rounded-md border border-background/20 px-1.5 py-1 text-background/90 hover:bg-background/10 hover:text-background">
              <span className="sm:hidden">Store</span><span className="hidden sm:inline">Back to store</span> <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          <form action={signOut}>
            <button className="inline-flex size-9 items-center justify-center rounded-md text-background/80 hover:bg-background/10 hover:text-background" aria-label="Sign out">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </header>
      <div className="flex flex-1 flex-col lg:flex-row">
        <WorkspaceNav groups={groups} />
        <main id="main" className="min-w-0 flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
    </I18nProvider>
  );
}
