"use client";
import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { recordAuthentication } from "@/lib/actions/staff";

const METHODS = ["tags", "stitching", "labels", "serial_number", "hardware", "materials", "uv_light", "smell", "packaging", "receipt", "third_party"];

type Proof = { kind: string; originalPrice: number | null; country: string | null };

export function AuthForm({ productId, brands, currentBrand, proof }: { productId: string; brands: { id: string; name: string }[]; currentBrand: string | null; proof: Proof }) {
  return (
    <ActionForm action={recordAuthentication} className="grid gap-5">
      <input type="hidden" name="productId" value={productId} />
      <fieldset className="grid gap-4 rounded-2xl border p-4">
        <legend className="px-1 text-sm font-semibold">Proof seen (buyers see this label)</legend>
        <p className="text-xs text-muted-foreground">Seller said: {proof.kind.replace("_", " ")}. Look at the papers on the right and pick what you actually saw.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Proof label" htmlFor="proof_level">
            <NativeSelect id="proof_level" name="proof_level" defaultValue={proof.kind}>
              <option value="receipt_tags">Receipt + tags</option>
              <option value="bought_abroad">Bought abroad (receipt + ticket)</option>
              <option value="tags_box">Original tags or box</option>
              <option value="none">No proof</option>
            </NativeSelect>
          </Field>
          <Field label="Original price (EGP)" htmlFor="original_price" hint="From the receipt. Leave empty if unknown.">
            <Input id="original_price" name="original_price" inputMode="decimal" defaultValue={proof.originalPrice ? String(proof.originalPrice / 100) : ""} />
          </Field>
          <Field label="Bought in" htmlFor="purchase_country" hint="Only for bought abroad.">
            <Input id="purchase_country" name="purchase_country" maxLength={60} defaultValue={proof.country ?? ""} />
          </Field>
        </div>
      </fieldset>
      <Field label="Verified brand" htmlFor="brand_id">
        <NativeSelect id="brand_id" name="brand_id" defaultValue={currentBrand ?? ""}>
          <option value="">Keep as submitted</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </NativeSelect>
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Checks performed</legend>
        <div className="flex flex-wrap gap-2">
          {METHODS.map((m) => (
            <label key={m} className="flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm has-[:checked]:border-foreground has-[:checked]:bg-muted">
              <input type="checkbox" name="methods" value={m} className="sr-only" /> {m.replace("_", " ")}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Verdict" htmlFor="result">
          <NativeSelect id="result" name="result" required defaultValue="">
            <option value="" disabled>Choose</option>
            <option value="authentic">Passed — list it</option>
            <option value="inconclusive">Unsure — second opinion</option>
            <option value="counterfeit">Looks fake — reject</option>
          </NativeSelect>
        </Field>
        <Field label="Confidence %" htmlFor="confidence" hint="Passing needs 80 or more and the brand box ticked">
          <Input id="confidence" name="confidence" type="number" min={0} max={100} required />
        </Field>
        <Field label="Serial / date code" htmlFor="serial"><Input id="serial" name="serial" /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="brand_verified" value="true" /> Brand matches the labels and papers</label>
      <Field label="Internal notes" htmlFor="notes"><Textarea id="notes" name="notes" rows={4} /></Field>
      <SubmitButton size="lg" className="w-fit">Save proof check</SubmitButton>
    </ActionForm>
  );
}
