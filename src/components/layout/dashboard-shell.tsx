import { DashboardNav, type NavItem } from "./dashboard-nav";

export function DashboardShell({
  title, subtitle, nav, children, top,
}: { title: string; subtitle?: string; nav: NavItem[]; children: React.ReactNode; top?: React.ReactNode }) {
  return (
    <div className="container-page py-6 lg:py-10">
      <div className="grid gap-6 lg:grid-cols-[220px_1fr] lg:gap-10">
        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          {top}
          <div className="mb-4 hidden lg:block">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{subtitle}</p>
            <p className="text-lg font-semibold">{title}</p>
          </div>
          <DashboardNav items={nav} />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
