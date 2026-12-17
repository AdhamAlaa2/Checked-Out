import { LinkButton } from "@/components/ui/link-button";
import { getI18n } from "@/i18n/server";

export default async function Forbidden() {
  const { tr } = await getI18n();
  return (
    <div className="container-page py-24 text-center">
      <h1 className="text-2xl font-semibold">{tr("You don't have access to this area", "ليس لديك صلاحية لدخول هذه الصفحة")}</h1>
      <p className="mt-2 text-muted-foreground">{tr("If you think this is a mistake, contact your administrator.", "إذا كنت ترى أن هذا خطأ، تواصل مع المسؤول.")}</p>
      <LinkButton href="/" className="mt-6">{tr("Back home", "العودة للرئيسية")}</LinkButton>
    </div>
  );
}
