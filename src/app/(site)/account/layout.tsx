import { DashboardShell } from "@/components/layout/dashboard-shell";
import type { NavItem } from "@/components/layout/dashboard-nav";
import { ModeSwitch } from "@/components/layout/mode-switch";
import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import type { Tr } from "@/i18n/config";

const nav = (tr: Tr): NavItem[] => [
  { href: "/account", label: tr("Overview", "نظرة عامة"), icon: "Home", exact: true },
  { href: "/account/orders", label: tr("Orders", "الطلبات"), icon: "Package" },
  { href: "/account/bids", label: tr("My bids", "مزايداتي"), icon: "Gavel" },
  { href: "/account/wishlist", label: tr("Wishlist", "المفضلة"), icon: "Heart" },
  { href: "/account/wallet", label: tr("Wallet", "المحفظة"), icon: "Wallet" },
  { href: "/account/notifications", label: tr("Notifications", "الإشعارات"), icon: "Bell" },
  { href: "/account/addresses", label: tr("Addresses", "العناوين"), icon: "MapPin" },
  { href: "/account/profile", label: tr("Profile", "الملف الشخصي"), icon: "User" },
  { href: "/account/support", label: tr("Support", "الدعم"), icon: "LifeBuoy" },
];

export default async function AccountLayout({ children }: LayoutProps<"/account">) {
  const session = await requireSession("/account");
  const { tr } = await getI18n();
  return (
    <DashboardShell
      title={session.profile?.full_name ?? tr("My account", "حسابي")}
      subtitle={tr("Buying", "الشراء")}
      nav={nav(tr)}
      top={<ModeSwitch mode="buy" isSeller={session.isSeller} />}
    >
      {children}
    </DashboardShell>
  );
}
