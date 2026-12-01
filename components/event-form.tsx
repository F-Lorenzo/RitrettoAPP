import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { isoToLocalInput } from "@/lib/format";
import type { EventType } from "@/lib/types";
import type { ActionResult } from "@/lib/types";
import type { ReactNode } from "react";

export type EventRecord = {
  id: string;
  name: string;
  topic: string | null;
  description: string | null;
  event_type_id: string;
  starts_at: string;
  location: string | null;
  capacity: number;
  status: string;
};

export function EventForm({
  action,
  types,
  event,
  submitLabel,
  extra,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  types: EventType[];
  event?: EventRecord;
  submitLabel: string;
  extra?: ReactNode;
}) {
  return (
    <ActionForm action={action} resetOnSuccess={!event} className="grid gap-3 sm:grid-cols-2">
      {event && <input type="hidden" name="id" value={event.id} />}
      <Field label="Nombre *"><Input name="name" defaultValue={event?.name} required /></Field>
      <Field label="Tema"><Input name="topic" defaultValue={event?.topic ?? ""} /></Field>
      <Field label="Tipo *" hint="Los virtuales y los pagos (Whisketters) no descuentan encuentros">
        <Select name="event_type_id" defaultValue={event?.event_type_id} required>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} {t.consumes_credit ? "(descuenta)" : "(no descuenta)"}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Fecha y hora *">
        <Input type="datetime-local" name="starts_at" defaultValue={event ? isoToLocalInput(event.starts_at) : ""} required />
      </Field>
      <Field label="Lugar"><Input name="location" defaultValue={event?.location ?? ""} /></Field>
      <Field label="Cupo *"><Input type="number" name="capacity" min={1} defaultValue={event?.capacity ?? 20} required /></Field>
      <Field label="Estado">
        <Select name="status" defaultValue={event?.status ?? "open"}>
          <option value="open">Abierto (link activo)</option>
          <option value="draft">Borrador (link desactivado)</option>
          {event && <option value="cancelled">Cancelado</option>}
          {event?.status === "closed" && <option value="closed">Cerrado</option>}
        </Select>
      </Field>
      <Field label="Descripción" className="sm:col-span-2">
        <Textarea name="description" defaultValue={event?.description ?? ""} />
      </Field>
      {extra}
      <div className="sm:col-span-2"><SubmitButton>{submitLabel}</SubmitButton></div>
    </ActionForm>
  );
}
