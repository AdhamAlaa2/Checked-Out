"use client";
import { useEffect, useRef, type RefObject } from "react";

type Snapshot = { name: string; value: string; checked?: boolean; kind: "text" | "check" | "radio" | "select-multi"; values?: string[] }[];

function snapshot(form: HTMLFormElement): Snapshot {
  const out: Snapshot = [];
  for (const el of Array.from(form.elements)) {
    if (el instanceof HTMLInputElement) {
      // hidden inputs are usually controlled by components (uploaders); file inputs can't be restored
      if (!el.name || el.type === "file" || el.type === "hidden" || el.type === "submit") continue;
      if (el.type === "checkbox") out.push({ name: el.name, value: el.value, checked: el.checked, kind: "check" });
      else if (el.type === "radio") out.push({ name: el.name, value: el.value, checked: el.checked, kind: "radio" });
      else out.push({ name: el.name, value: el.value, kind: "text" });
    } else if (el instanceof HTMLTextAreaElement && el.name) {
      out.push({ name: el.name, value: el.value, kind: "text" });
    } else if (el instanceof HTMLSelectElement && el.name) {
      out.push({ name: el.name, value: el.value, kind: el.multiple ? "select-multi" : "text", values: Array.from(el.selectedOptions).map((o) => o.value) });
    }
  }
  return out;
}

function restore(form: HTMLFormElement, snap: Snapshot) {
  for (const s of snap) {
    const nodes = Array.from(form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${CSS.escape(s.name)}"]`));
    for (const el of nodes) {
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        if (el.value === s.value) el.checked = Boolean(s.checked);
      } else if (el instanceof HTMLSelectElement && s.kind === "select-multi") {
        for (const o of Array.from(el.options)) o.selected = s.values?.includes(o.value) ?? false;
      } else if (!(el instanceof HTMLInputElement && (el.type === "file" || el.type === "hidden"))) {
        el.value = s.value;
      }
    }
  }
}

/**
 * React 19 resets a <form action={...}> after every submission. That's right on
 * success but infuriating on a validation error. This keeps what the user typed
 * whenever the action returns `{ ok: false }`.
 * Usage: const ref = usePreserveFormOnError(state); <form ref={ref} onSubmit={...}>
 */
export function usePreserveFormOnError(state: { ok: boolean } | null): {
  formRef: RefObject<HTMLFormElement | null>;
  capture: () => void;
} {
  const formRef = useRef<HTMLFormElement | null>(null);
  const last = useRef<Snapshot | null>(null);

  useEffect(() => {
    if (state && !state.ok && formRef.current && last.current) {
      const form = formRef.current;
      const snap = last.current;
      // React's post-action reset can land after the next frame: restore on the frame and again once it has run.
      const frame = requestAnimationFrame(() => restore(form, snap));
      const later = setTimeout(() => restore(form, snap), 60);
      return () => { cancelAnimationFrame(frame); clearTimeout(later); };
    }
  }, [state]);

  return {
    formRef,
    capture: () => {
      if (formRef.current) last.current = snapshot(formRef.current);
    },
  };
}
