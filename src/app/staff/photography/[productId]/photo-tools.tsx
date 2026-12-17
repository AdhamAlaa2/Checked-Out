"use client";
import { useRouter } from "next/navigation";
import { FileUploader } from "@/components/forms/file-uploader";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/forms/submit-button";
import { addProductImage, completePhotography } from "@/lib/actions/staff";

export function PhotoTools({ productId, userId, count, minPhotos }: { productId: string; userId: string; count: number; minPhotos: number }) {
  const router = useRouter();
  return (
    <div className="space-y-6">
      <FileUploader
        bucket="product-images"
        userId={userId}
        folder={productId}
        name="ignored"
        max={20}
        label="Upload"
        onUploaded={async (path, url) => {
          if (url) await addProductImage(productId, path, url);
          router.refresh();
        }}
      />
      <ActionForm action={completePhotography}>
        <input type="hidden" name="productId" value={productId} />
        <SubmitButton size="lg" disabled={count < minPhotos}>Finish & put on sale</SubmitButton>
        {count < minPhotos && <p className="text-xs text-muted-foreground">Upload at least {minPhotos} photos ({count}/{minPhotos}).</p>}
      </ActionForm>
    </div>
  );
}
