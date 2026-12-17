import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/layout/page-header";
import { loadInspection, SubmissionSummary } from "@/components/staff/submission-context";
import { QualityForm } from "./quality-form";

export default async function QualityPage({ params }: PageProps<"/staff/quality/[productId]">) {
  await requireRole(["quality_inspector"]);
  const { productId } = await params;
  const ctx = await loadInspection(productId);
  const template = (ctx.product.category as { measurement_template: string[] } | null)?.measurement_template ?? [];
  return (
    <>
      <PageHeader title="Quality inspection" />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <QualityForm productId={productId} template={template} sizeLabel={ctx.product.size_label} />
        <SubmissionSummary {...ctx} />
      </div>
    </>
  );
}
