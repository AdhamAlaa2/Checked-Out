import { requireRole } from "@/lib/auth";
import { getTaxonomy } from "@/lib/queries";
import { PageHeader } from "@/components/layout/page-header";
import { loadInspection, SubmissionSummary } from "@/components/staff/submission-context";
import { AuthForm } from "./auth-form";

export default async function AuthenticatePage({ params }: PageProps<"/staff/authentication/[productId]">) {
  await requireRole(["authenticator"]);
  const { productId } = await params;
  const [ctx, { brands }] = await Promise.all([loadInspection(productId), getTaxonomy()]);
  return (
    <>
      <PageHeader title="Proof check" description="Check the papers and the item. Turn away anything that looks fake." />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <AuthForm
          productId={productId}
          brands={brands}
          currentBrand={ctx.product.brand_id}
          proof={{
            kind: ctx.product.submission?.proof_kind ?? "none",
            originalPrice: ctx.product.submission?.original_price ?? null,
            country: ctx.product.submission?.purchase_country ?? null,
          }}
        />
        <SubmissionSummary {...ctx} />
      </div>
    </>
  );
}
