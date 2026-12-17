import { LinkButton } from "@/components/ui/link-button";
import { getI18n } from "@/i18n/server";

export default async function Suspended() {
  const { tr } = await getI18n();
  return (
    <div className="container-page py-24 text-center">
      <h1 className="text-2xl font-semibold">{tr("Your account is on hold", "حسابك معلّق مؤقتاً")}</h1>
      <p className="mt-2 text-muted-foreground">{tr("Our trust & safety team is reviewing recent activity. Please contact support.", "فريق الأمان يراجع النشاط الأخير على حسابك. تواصل مع الدعم من فضلك.")}</p>
      <LinkButton href="mailto:support@checkedout.eg" className="mt-6">{tr("Contact support", "تواصل مع الدعم")}</LinkButton>
    </div>
  );
}
