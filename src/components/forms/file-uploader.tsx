"use client";
import { useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/**
 * Uploads straight from the browser to Supabase Storage (RLS restricts the
 * caller to their own `<userId>/...` folder) and exposes the resulting
 * storage paths to the surrounding <form> via a hidden input.
 */
export function FileUploader({
  bucket, userId, name, folder = "", max = 8, accept = "image/*", label = "Add photos",
  onUploaded,
}: {
  bucket: string; userId: string; name: string; folder?: string; max?: number; accept?: string; label?: string;
  onUploaded?: (path: string, publicUrl: string | null) => Promise<void> | void;
}) {
  const { tr } = useI18n();
  const [paths, setPaths] = useState<{ path: string; preview: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const next = [...paths];
    for (const file of Array.from(files).slice(0, max - paths.length)) {
      if (!TYPES.includes(file.type)) { setError(tr("Only JPG, PNG, WebP or PDF files.", "يُسمح فقط بملفات JPG أو PNG أو WebP أو PDF.")); continue; }
      if (file.size > MAX_BYTES) { setError(tr("Files must be under 10 MB.", "حجم الملف يجب أن يكون أقل من 10 ميجابايت.")); continue; }
      const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `${userId}/${folder ? `${folder}/` : ""}${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) { setError(upErr.message); continue; }
      const publicUrl = bucket === "product-images" ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl : null;
      await onUploaded?.(path, publicUrl);
      next.push({ path, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : "" });
    }
    setPaths(next);
    setBusy(false);
  }

  return (
    <div>
      <input type="hidden" name={name} value={paths.map((p) => p.path).join(",")} />
      <div className="flex flex-wrap gap-2">
        {paths.map((p) => (
          <div key={p.path} className="relative size-20 overflow-hidden rounded-lg border bg-muted">
            {p.preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.preview} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-xs">PDF</span>
            )}
            {!onUploaded && (
              <button type="button" onClick={() => setPaths(paths.filter((x) => x.path !== p.path))} className="absolute end-1 top-1 rounded-full bg-background/90 p-0.5" aria-label={tr("Remove", "إزالة")}>
                <X className="size-3" />
              </button>
            )}
          </div>
        ))}
        {paths.length < max && (
          <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted-foreground hover:border-foreground">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            {label}
            <input type="file" accept={accept} multiple={max > 1} className="sr-only" onChange={(e) => onFiles(e.target.files)} disabled={busy} />
          </label>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
