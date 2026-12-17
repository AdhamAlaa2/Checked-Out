import { DashboardShell } from "@/components/layout/dashboard-shell";
import type { NavItem } from "@/components/layout/dashboard-nav";
import { ModeSwitch } from "@/components/layout/mode-switch";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import type { Tr } from "@/i18n/config";

const navItems = (tr: Tr): NavItem[] => [
  { href: "/seller", label: tr("Overview", "نظرة عامة"), icon: "BarChart3", exact: true },
  { href: "/seller/submit", label: tr("Submit item", "إرسال قطعة"), icon: "PackagePlus" },
  { href: "/seller/submissions", label: tr("Verification", "الفحص"), icon: "ShieldCheck" },
  { href: "/seller/listings", label: tr("Listings", "المعروضات"), icon: "Tag" },
  { href: "/seller/auctions", label: tr("Auctions", "المزادات"), icon: "Gavel" },
  { href: "/seller/sales", label: tr("Sales", "المبيعات"), icon: "ShoppingBag" },
  { href: "/seller/payouts", label: tr("Payouts", "السحب"), icon: "Banknote" },
  { href: "/seller/subscription", label: tr("Membership", "الاشتراك"), icon: "CreditCard" },
];

export default async function SellerLayout({ children }: LayoutProps<"/seller">) {
  const session = await requireSession("/seller");
  const { tr } = await getI18n();
  const NAV = navItems(tr);
  // Non-sellers only see the membership page, so hide the rest of the seller nav for them.
  const nav = session.isSeller ? NAV : NAV.filter((n) => n.href === "/seller/subscription");
  return (
    <DashboardShell title={tr("Seller studio", "استوديو البائع")} subtitle={tr("Selling", "البيع")} nav={nav} top={<ModeSwitch mode="sell" isSeller={session.isSeller} />}>
      {children}
    </DashboardShell>
  );
}
