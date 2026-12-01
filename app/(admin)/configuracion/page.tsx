import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Details, Field, Input, PageHeader, Select } from "@/components/ui";
import { fmtMoney } from "@/lib/format";
import type { EventType, Plan } from "@/lib/types";
import { saveEventType, savePlan } from "./actions";

export const metadata: Metadata = { title: "Planes y tipos de evento" };

function PlanFields({ plan }: { plan?: Plan }) {
  return (
    <>
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <Field label="Código"><Input name="code" defaultValue={plan?.code} required /></Field>
      <Field label="Nombre"><Input name="name" defaultValue={plan?.name} required /></Field>
      <Field label="Tipo">
        <Select name="kind" defaultValue={plan?.kind ?? "credits"}>
          <option value="credits">Por cantidad de encuentros</option>
          <option value="unlimited">Ilimitado (anual)</option>
        </Select>
      </Field>
      <Field label="Encuentros" hint="Solo para planes por cantidad"><Input name="credits" type="number" min={1} defaultValue={plan?.credits ?? ""} /></Field>
      <Field label="Precio"><Input name="price" inputMode="decimal" defaultValue={plan?.price ?? 0} /></Field>
      <Field label="Vigencia (meses)"><Input name="validity_months" type="number" min={1} defaultValue={plan?.validity_months ?? 12} /></Field>
      <Field label="Orden"><Input name="sort_order" type="number" defaultValue={plan?.sort_order ?? 0} /></Field>
      {plan && (
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={plan.active} /> Activo
        </label>
      )}
    </>
  );
}

export default async function ConfigPage() {
  const { supabase } = await requireAdmin();
  const [{ data: plans }, { data: types }] = await Promise.all([
    supabase.from("plans").select("*").order("sort_order"),
    supabase.from("event_types").select("*").order("name"),
  ]);

  return (
    <>
      <PageHeader title="Planes y tipos de evento" subtitle="Cambiar el precio de un plan no modifica las suscripciones ya vendidas." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Planes">
          <div className="space-y-2">
            {((plans ?? []) as Plan[]).map((p) => (
              <Details
                key={p.id}
                summary={
                  <span className={p.active ? "" : "opacity-50"}>
                    {p.name} · {p.kind === "unlimited" ? "ilimitado" : `${p.credits} encuentros`} · {fmtMoney(p.price)} · {p.validity_months} meses
                  </span>
                }
              >
                <ActionForm action={savePlan} resetOnSuccess={false} className="grid gap-3 sm:grid-cols-2">
                  <PlanFields plan={p} />
                  <div className="sm:col-span-2"><SubmitButton size="sm">Guardar</SubmitButton></div>
                </ActionForm>
              </Details>
            ))}
            <Details summary="+ Nuevo plan">
              <ActionForm action={savePlan} className="grid gap-3 sm:grid-cols-2">
                <PlanFields />
                <div className="sm:col-span-2"><SubmitButton size="sm">Crear plan</SubmitButton></div>
              </ActionForm>
            </Details>
          </div>
        </Card>
        <Card title="Tipos de evento">
          <div className="space-y-2">
            {((types ?? []) as EventType[]).map((t) => (
              <ActionForm key={t.id} action={saveEventType} resetOnSuccess={false} className="flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 p-2">
                <input type="hidden" name="id" value={t.id} />
                <Input name="name" defaultValue={t.name} className="w-48 flex-1" />
                <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="consumes_credit" defaultChecked={t.consumes_credit} /> Descuenta</label>
                <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="active" defaultChecked={t.active} /> Activo</label>
                <SubmitButton size="sm" variant="secondary">Guardar</SubmitButton>
              </ActionForm>
            ))}
            <ActionForm action={saveEventType} className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-stone-300 p-2">
              <Input name="name" placeholder="Nuevo tipo…" className="w-48 flex-1" required />
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="consumes_credit" defaultChecked /> Descuenta</label>
              <SubmitButton size="sm">Agregar</SubmitButton>
            </ActionForm>
          </div>
          <p className="mt-3 text-xs text-stone-500">Los eventos virtuales y los pagos (Whisketters) no descuentan encuentros de la suscripción.</p>
        </Card>
      </div>
    </>
  );
}
