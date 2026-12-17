import { redirect } from "next/navigation";
import { hasRole, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { STAFF_ROLES } from "@/lib/types";
import { LinkButton } from "@/components/ui/link-button";

const STAGE_TOOL: Record<string, string> = {
  in_authentication: "/staff/authentication/",
  in_quality: "/staff/quality/",
  in_photography: "/staff/photography/",
};

/** Code lookup from the workspace bar: SUB-, CO-, ORD-, TKT- → the right screen. */
export default async function GoToCode({ searchParams }: PageProps<"/staff/go">) {
  const session = await requireRole(STAFF_ROLES);
  const { find: raw } = await searchParams;
  const code = (typeof raw === "string" ? raw : "").trim().toUpperCase().replace(/\s+/g, "");
  const supabase = await createClient();

  if (code.startsWith("SUB-")) {
    const { data: s } = await supabase.from("item_submissions").select("id, status, product:products(id)").eq("code", code).maybeSingle();
    if (s) {
      const product = s.product as unknown as { id: string } | { id: string }[] | null;
      const pid = Array.isArray(product) ? product[0]?.id : product?.id;
      if (["submitted", "awaiting_dropoff"].includes(s.status)) redirect(`/staff/intake?code=${encodeURIComponent(code)}`);
      if (STAGE_TOOL[s.status] && pid) redirect(`${STAGE_TOOL[s.status]}${pid}`);
      redirect(hasRole(session, "admin") ? "/admin/submissions" : "/staff");
    }
  } else if (code.startsWith("CO-")) {
    const { data: p } = await supabase.from("products").select("id, slug, status, submission:item_submissions(status)").eq("sku", code).maybeSingle();
    if (p) {
      const sub = p.submission as unknown as { status: string } | null;
      if (p.status === "draft" && sub && STAGE_TOOL[sub.status]) redirect(`${STAGE_TOOL[sub.status]}${p.id}`);
      redirect(`/products/${p.slug}`);
    }
  } else if (code.startsWith("ORD-")) {
    const { data: o } = await supabase.from("orders").select("id, status").eq("code", code).maybeSingle();
    if (o) {
      if (hasRole(session, "support", "finance")) redirect(`/admin/orders/${o.id}`);
      redirect(o.status === "paid" ? "/staff/warehouse" : "/staff/delivery");
    }
  } else if (code.startsWith("TKT-")) {
    const { data: t } = await supabase.from("support_tickets").select("id").eq("code", code).maybeSingle();
    if (t) redirect(`/staff/support/${t.id}`);
  }

  return (
    <div className="max-w-md py-10">
      <h1 className="text-2xl font-semibold">Nothing found for &ldquo;{code || "—"}&rdquo;</h1>
      <p className="mt-2 text-sm text-muted-foreground">Check the code on the label or bag. Codes start with SUB-, CO-, ORD- or TKT-.</p>
      <LinkButton href="/staff" className="mt-6">Back to today</LinkButton>
    </div>
  );
}
