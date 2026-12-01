"use client";

import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { login } from "./actions";

export function LoginForm() {
  return (
    <ActionForm action={login} resetOnSuccess={false} className="space-y-4 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Contraseña">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton>Ingresar</SubmitButton>
    </ActionForm>
  );
}
