import { requireSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getDeliveryZones } from "@/lib/queries";
import { deleteAddress, setDefaultAddress } from "@/lib/actions/account";
import { PageHeader } from "@/components/layout/page-header";
import { AddressForm } from "@/components/forms/address-form";
import { Badge } from "@/components/ui/badge";

export default async function AddressesPage() {
  const session = await requireSession();
  const supabase = await createClient();
  const { tr, locale } = await getI18n();
  const [{ data: addresses }, zones] = await Promise.all([
    supabase.from("shipping_addresses").select("*, zone:delivery_zones(name, name_ar)").eq("user_id", session.userId).order("created_at"),
    getDeliveryZones(),
  ]);
  return (
    <>
      <PageHeader title={tr("Addresses", "العناوين")} description={tr("We deliver to Cairo, Sheikh Zayed and 6th of October. Your default address is used for auction wins.", "نوصّل إلى القاهرة والشيخ زايد و6 أكتوبر. عنوانك الافتراضي يُستخدم عند الفوز بالمزادات.")} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {(addresses ?? []).map((a) => (
          <li key={a.id} className="rounded-2xl border p-4 text-sm">
            <div className="flex items-center justify-between">
              <p className="font-medium">{a.recipient_name}</p>
              {a.is_default && <Badge variant="secondary">{tr("Default", "افتراضي")}</Badge>}
            </div>
            <p className="mt-1 text-muted-foreground">{a.street}{a.building ? `, ${tr("bldg", "عمارة")} ${a.building}` : ""}{a.apartment ? `, ${tr("apt", "شقة")} ${a.apartment}` : ""}<br />{a.district}, {(() => { const z = a.zone as { name: string; name_ar: string | null } | null; return locale === "ar" && z?.name_ar ? z.name_ar : z?.name; })()}<br /><span dir="ltr">{a.phone}</span></p>
            <div className="mt-3 flex gap-3 text-xs">
              {!a.is_default && <form action={setDefaultAddress}><input type="hidden" name="id" value={a.id} /><button className="underline">{tr("Make default", "اجعله افتراضياً")}</button></form>}
              <form action={deleteAddress}><input type="hidden" name="id" value={a.id} /><button className="text-destructive underline">{tr("Delete", "حذف")}</button></form>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-8 rounded-2xl border p-5">
        <h2 className="mb-4 font-semibold">{tr("Add address", "إضافة عنوان")}</h2>
        <AddressForm zones={zones} />
      </div>
    </>
  );
}
