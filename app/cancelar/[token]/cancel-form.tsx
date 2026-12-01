"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { publicCancel } from "@/app/e/actions";

export function CancelForm({ token }: { token: string }) {
  const [state, action] = useActionState(publicCancel, null);
  if (state?.ok) return <p className="rounded-lg bg-stone-100 p-3 text-sm">{state.message}</p>;
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <SubmitButton variant="danger" confirm="¿Seguro que querés cancelar tu inscripción?">Cancelar mi inscripción</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
