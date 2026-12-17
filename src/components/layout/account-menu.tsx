"use client";
import Link from "next/link";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import {
  Banknote, Gavel, Heart, LayoutDashboard, LifeBuoy, LogOut, Package, PackagePlus, ShieldCheck, Store, User, Wallet,
} from "lucide-react";
import { signOut } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";

interface Props {
  name: string;
  email: string | null;
  isSeller: boolean;
  isStaff: boolean;
  isAdmin: boolean;
}

const itemClass =
  "flex w-full cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-muted";

function Item({ href, icon: Icon, children }: { href: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <MenuPrimitive.LinkItem closeOnClick className={itemClass} render={<Link href={href} />}>
      <Icon className="size-4 text-muted-foreground" aria-hidden />
      {children}
    </MenuPrimitive.LinkItem>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <MenuPrimitive.Group className="py-1">
      <MenuPrimitive.GroupLabel className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </MenuPrimitive.GroupLabel>
      {children}
    </MenuPrimitive.Group>
  );
}

/** One place to reach buying, selling, staff and admin areas. */
export function AccountMenu({ name, email, isSeller, isStaff, isAdmin }: Props) {
  const { t } = useI18n();
  return (
    <>
      <form id="signout-form" action={signOut} className="hidden" />
      <MenuPrimitive.Root>
        <MenuPrimitive.Trigger
          className="inline-flex size-9 items-center justify-center rounded-lg outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-[popup-open]:bg-muted"
          aria-label={t.common.accountMenu}
        >
          <User className="size-5" />
        </MenuPrimitive.Trigger>
        <MenuPrimitive.Portal>
          <MenuPrimitive.Positioner align="end" sideOffset={8} className="z-50 outline-none">
            <MenuPrimitive.Popup
              className={cn(
                "w-64 origin-(--transform-origin) rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none",
                "transition-[transform,opacity] data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
              )}
            >
              <div className="border-b px-2.5 pb-2.5 pt-1.5">
                <p className="truncate text-sm font-semibold">{name}</p>
                {email && <p className="truncate text-xs text-muted-foreground">{email}</p>}
              </div>

              <Section label={t.nav.buying}>
                <Item href="/account" icon={LayoutDashboard}>{t.nav.overview}</Item>
                <Item href="/account/orders" icon={Package}>{t.nav.orders}</Item>
                <Item href="/account/bids" icon={Gavel}>{t.nav.myBids}</Item>
                <Item href="/account/wishlist" icon={Heart}>{t.common.wishlist}</Item>
                <Item href="/account/wallet" icon={Wallet}>{t.nav.wallet}</Item>
              </Section>

              <div className="border-t">
                <Section label={t.nav.selling}>
                  {isSeller ? (
                    <>
                      <Item href="/seller" icon={Store}>{t.nav.sellerStudio}</Item>
                      <Item href="/seller/submit" icon={PackagePlus}>{t.nav.submitItem}</Item>
                      <Item href="/seller/payouts" icon={Banknote}>{t.nav.payouts}</Item>
                    </>
                  ) : (
                    <Item href="/seller/subscription" icon={Store}>{t.nav.startSellingPrice}</Item>
                  )}
                </Section>
              </div>

              {(isStaff || isAdmin) && (
                <div className="border-t">
                  <Section label={t.nav.team}>
                    {isStaff && <Item href="/staff" icon={ShieldCheck}>{t.nav.staffTools}</Item>}
                    {isAdmin && <Item href="/admin" icon={LayoutDashboard}>{t.nav.admin}</Item>}
                  </Section>
                </div>
              )}

              <div className="border-t pt-1">
                <Item href="/account/profile" icon={User}>{t.nav.profile}</Item>
                <Item href="/account/support" icon={LifeBuoy}>{t.nav.help}</Item>
                <MenuPrimitive.Item className={itemClass} render={<button type="submit" form="signout-form" />}>
                  <LogOut className="size-4 text-muted-foreground" aria-hidden />
                  {t.common.signOut}
                </MenuPrimitive.Item>
              </div>
            </MenuPrimitive.Popup>
          </MenuPrimitive.Positioner>
        </MenuPrimitive.Portal>
      </MenuPrimitive.Root>
    </>
  );
}
