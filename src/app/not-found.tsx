import { LinkButton } from "@/components/ui/link-button";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { tr } = await getI18n();
  return (
    <>
      <SiteHeader />
      <div id="main" className="container-page flex-1 py-24 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">404</p>
        <h1 className="mt-2 text-2xl font-semibold">{tr("This page has checked out", "هذه الصفحة غير موجودة")}</h1>
        <LinkButton href="/shop" className="mt-6">{tr("Browse the shop", "تصفّح المتجر")}</LinkButton>
      </div>
      <SiteFooter />
    </>
  );
}
