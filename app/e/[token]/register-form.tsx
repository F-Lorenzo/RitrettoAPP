"use client";

import Link from "next/link";
import { useActionState } from "react";
import { SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { publicRegister } from "../actions";

export function RegisterForm({ token, full }: { token: string; full: boolean }) {
  const [state, action] = useActionState(publicRegister, null);

  if (state?.ok && state.cancelToken) {
    const cancelPath = `/cancelar/${state.cancelToken}`;
    return (
      <div className="space-y-3">
        <div className={state.status === "confirmed" ? "rounded-lg bg-emerald-50 p-4 text-emerald-900" : "rounded-lg bg-amber-50 p-4 text-amber-900"}>
          <p className="font-medium">{state.message}</p>
          {state.needsApproval && <p className="mt-1 text-sm">El equipo de Ristretto va a validar tus datos.</p>}
        </div>
        <p className="text-sm text-stone-600">
          Guardá este link por si necesitás cancelar:{" "}
          <Link href={cancelPath} className="break-all text-amber-900 underline">
            {typeof window !== "undefined" ? window.location.origin : ""}{cancelPath}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field label="Tu email">
        <Input name="email" type="email" required defaultValue={state?.email} autoComplete="email" />
      </Field>
      {state?.needsDetails && (
        <>
          <Field label="Nombre y apellido"><Input name="full_name" required autoComplete="name" /></Field>
          <Field label="Empresa"><Input name="company" required autoComplete="organization" /></Field>
          <Field label="Teléfono"><Input name="phone" type="tel" autoComplete="tel" /></Field>
        </>
      )}
      {state && !state.ok && (
        <p className={state.needsDetails ? "text-sm text-amber-800" : "text-sm text-rose-700"}>{state.message}</p>
      )}
      <SubmitButton>{full ? "Anotarme en lista de espera" : "Confirmar mi lugar"}</SubmitButton>
    </form>
  );
}
