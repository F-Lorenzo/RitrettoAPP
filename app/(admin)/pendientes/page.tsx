import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ActionForm, InlineAction, SubmitButton } from "@/components/forms";
import { Card, Empty, Field, Input, PageHeader, Select, StatusBadge } from "@/components/ui";
import { REGISTRATION_STATUS, fmtDateTime } from "@/lib/format";
import { approveRegistration, rejectRegistration } from "./actions";

export const metadata: Metadata = { title: "Pendientes" };

export default async function PendingPage() {
  const { supabase } = await requireAdmin();
  const [{ data: pending }, { data: companies }] = await Promise.all([
    supabase
      .from("registrations")
      .select("id, status, guest_name, guest_email, guest_company, guest_phone, registered_at, events(id, name, starts_at)")
      .is("employee_id", null)
      .in("status", ["confirmed", "waitlisted", "attended", "no_show"])
      .order("registered_at"),
    supabase.from("companies").select("id, name").order("name"),
  ]);
  const { data: knownEmails } = pending?.length
    ? await supabase.from("employees").select("email, companies(name)").in("email", pending.map((p) => p.guest_email!))
    : { data: [] };

  return (
    <>
      <PageHeader
        title="Inscripciones pendientes"
        subtitle="Personas que se anotaron por link con un email que no estaba cargado. Ya tienen su lugar reservado: asignalas a una empresa."
      />
      {!pending?.length ? (
        <Card><Empty>No hay inscripciones pendientes. 🎉</Empty></Card>
      ) : (
        <div className="space-y-3">
          {pending.map((p) => {
            const ev = p.events as unknown as { id: string; name: string; starts_at: string };
            const match = companies?.find((c) => c.name.trim().toLowerCase() === p.guest_company?.trim().toLowerCase());
            const known = knownEmails?.find((k) => k.email === p.guest_email);
            return (
              <Card key={p.id}>
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{p.guest_name} <span className="text-sm text-stone-500">· {p.guest_email}{p.guest_phone && ` · ${p.guest_phone}`}</span></div>
                    <div className="text-sm text-stone-600">
                      Dice ser de <strong>{p.guest_company}</strong> · <Link href={`/eventos/${ev.id}`} className="text-amber-900 hover:underline">{ev.name}</Link> ({fmtDateTime(ev.starts_at)})
                    </div>
                  </div>
                  <StatusBadge map={REGISTRATION_STATUS} value={p.status} />
                </div>
                {known && (
                  <p className="mb-2 text-sm text-amber-800">
                    Este email ya existe como empleado de {(known.companies as unknown as { name: string } | null)?.name}: al aprobar se vincula a esa persona.
                  </p>
                )}
                <ActionForm action={approveRegistration} className="grid items-end gap-3 sm:grid-cols-4">
                  <input type="hidden" name="registration_id" value={p.id} />
                  <input type="hidden" name="phone" value={p.guest_phone ?? ""} />
                  <Field label="Nombre"><Input name="full_name" defaultValue={p.guest_name ?? ""} required /></Field>
                  <Field label="Email"><Input name="email" type="email" defaultValue={p.guest_email ?? ""} required /></Field>
                  <Field label="Empresa">
                    <Select name="company_id" defaultValue={match?.id ?? "__new__"}>
                      <option value="__new__">➕ Crear empresa nueva</option>
                      {(companies ?? []).map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Nombre de empresa nueva"><Input name="new_company" defaultValue={match ? "" : p.guest_company ?? ""} /></Field>
                  <div className="flex gap-2 sm:col-span-4">
                    <SubmitButton>Aprobar</SubmitButton>
                  </div>
                </ActionForm>
                <div className="mt-2 text-right">
                  <InlineAction action={rejectRegistration} fields={{ id: p.id }} label="Rechazar inscripción" variant="danger" confirm="¿Rechazar? Se libera el lugar." />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
