"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/forms/action-form";
import { Field } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { recordQuality } from "@/lib/actions/staff";
import { CONDITION_LABELS, FIT_LABELS, MEASUREMENT_LABELS } from "@/lib/labels";

export function QualityForm({ productId, template, sizeLabel }: { productId: string; template: string[]; sizeLabel: string | null }) {
  const [defects, setDefects] = useState<number[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const keys = [...template, ...extra];

  return (
    <ActionForm action={recordQuality} className="grid gap-6">
      <input type="hidden" name="productId" value={productId} />
      <section className="grid gap-4 sm:grid-cols-3">
        <Field label="Quality score" htmlFor="score" hint="0–5, half steps">
          <NativeSelect id="score" name="score" required defaultValue="">
            <option value="" disabled>Score</option>
            {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1].map((n) => <option key={n} value={n}>{n.toFixed(1)}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Condition grade" htmlFor="grade">
          <NativeSelect id="grade" name="grade" required>{Object.entries(CONDITION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</NativeSelect>
        </Field>
        <Field label="Fit" htmlFor="fit">
          <NativeSelect id="fit" name="fit">{Object.entries(FIT_LABELS).map(([k, v]) => <option key={k} value={k}>{v === "—" ? "Not applicable" : v}</option>)}</NativeSelect>
        </Field>
        <Field label="Material" htmlFor="material"><Input id="material" name="material" placeholder="100% Cotton" /></Field>
        <Field label="Colour" htmlFor="color"><Input id="color" name="color" /></Field>
        <Field label="Size (label)" htmlFor="size_label"><Input id="size_label" name="size_label" defaultValue={sizeLabel ?? ""} /></Field>
        <Field label="Target" htmlFor="gender">
          <NativeSelect id="gender" name="gender" defaultValue=""><option value="">—</option><option value="men">Men</option><option value="women">Women</option><option value="unisex">Unisex</option><option value="kids">Kids</option></NativeSelect>
        </Field>
      </section>

      <section>
        <h3 className="mb-3 text-sm font-semibold">Measurements (mm) <span className="font-normal text-muted-foreground">— required fields come from the category template</span></h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {keys.map((k) => (
            <label key={k} className="grid gap-1 text-xs">
              {MEASUREMENT_LABELS[k] ?? k}{template.includes(k) && " *"}
              <Input name={`m_${k}`} type="number" min={1} max={4999} required={template.includes(k)} className="tabular-nums" />
            </label>
          ))}
        </div>
        <NativeSelect className="mt-3 w-60" value="" onChange={(e) => e.target.value && setExtra([...extra, e.target.value])}>
          <option value="">+ Add measurement…</option>
          {Object.keys(MEASUREMENT_LABELS).filter((k) => !keys.includes(k)).map((k) => <option key={k} value={k}>{MEASUREMENT_LABELS[k]}</option>)}
        </NativeSelect>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Flaws</h3>
          <Button type="button" variant="outline" size="sm" onClick={() => setDefects([...defects, Date.now()])}><Plus /> Add flaw</Button>
        </div>
        {defects.length === 0 && <p className="text-sm text-muted-foreground">No flaws recorded.</p>}
        <div className="space-y-2">
          {defects.map((id) => (
            <div key={id} className="grid gap-2 sm:grid-cols-[1fr_2fr_140px_auto]">
              <Input name="d_location" placeholder="Location (e.g. left cuff)" required />
              <Input name="d_description" placeholder="Description" required />
              <NativeSelect name="d_severity"><option value="minor">Minor</option><option value="moderate">Moderate</option><option value="major">Major</option></NativeSelect>
              <Button type="button" variant="ghost" size="icon" onClick={() => setDefects(defects.filter((d) => d !== id))} aria-label="Remove flaw"><Trash2 /></Button>
            </div>
          ))}
        </div>
      </section>

      <Field label="Condition summary (shown to buyers)" htmlFor="summary"><Textarea id="summary" name="summary" rows={3} required /></Field>
      <Field label="Listing description" htmlFor="description"><Textarea id="description" name="description" rows={4} /></Field>
      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Recommended price (EGP)" htmlFor="recommended_price"><Input id="recommended_price" name="recommended_price" inputMode="decimal" required /></Field>
        <Field label="Pricing rationale (shown to seller)" htmlFor="rationale"><Input id="rationale" name="rationale" placeholder="Comparable sales, retail price, condition" /></Field>
      </section>
      <p className="text-xs text-muted-foreground">Scores below 2.0 are automatically rejected and returned to the seller.</p>
      <SubmitButton size="lg" className="w-fit">Save report & send to seller for approval</SubmitButton>
    </ActionForm>
  );
}
