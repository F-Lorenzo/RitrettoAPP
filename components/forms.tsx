"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, cx, type ButtonVariant } from "./ui";
import type { ActionResult } from "@/lib/types";

type Action = (prev: ActionResult, formData: FormData) => Promise<ActionResult>;

export function SubmitButton({ children, variant = "primary", size = "md", confirm }: { children: ReactNode; variant?: ButtonVariant; size?: "sm" | "md"; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClass(variant, size)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? "Guardando…" : children}
    </button>
  );
}

/** Form con mensaje de resultado. Se resetea solo si la acción salió bien. */
export function ActionForm({ action, children, className, resetOnSuccess = true }: { action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean }) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      <FormMessage state={state} />
    </form>
  );
}

export function FormMessage({ state }: { state: ActionResult }) {
  if (!state?.message) return null;
  return (
    <p role="status" className={cx("mt-2 text-sm", state.ok ? "text-emerald-700" : "text-rose-700")}>
      {state.message}
    </p>
  );
}

/** Botón que ejecuta una acción con campos ocultos (ej. check-in, cancelar). */
export function InlineAction({ action, fields, label, variant = "secondary", confirm }: { action: Action; fields: Record<string, string>; label: ReactNode; variant?: ButtonVariant; confirm?: string }) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="inline-flex flex-col items-start">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton variant={variant} size="sm" confirm={confirm}>
        {label}
      </SubmitButton>
      {state && !state.ok && <span className="mt-1 max-w-48 text-xs text-rose-700">{state.message}</span>}
    </form>
  );
}

export function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  return (
    <button
      type="button"
      className={buttonClass("secondary", "sm")}
      onClick={async (e) => {
        const btn = e.currentTarget;
        await navigator.clipboard.writeText(text);
        const prev = btn.textContent;
        btn.textContent = "¡Copiado!";
        setTimeout(() => (btn.textContent = prev), 1500);
      }}
    >
      {label}
    </button>
  );
}
