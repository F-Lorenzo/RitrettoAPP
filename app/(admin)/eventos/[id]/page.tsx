import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { ActionForm, CopyButton, InlineAction, SubmitButton } from "@/components/forms";
import { Badge, Card, Details, Empty, Field, LinkButton, PageHeader, Select, Stat, StatusBadge, Table, Td, Th } from "@/components/ui";
import { EventForm, type EventRecord } from "@/components/event-form";
import { EVENT_STATUS, REGISTRATION_STATUS, fmtDateTime } from "@/lib/format";
import { CHARGED_STATUSES, OCCUPYING_STATUSES, type RegistrationStatus } from "@/lib/domain/rules";
import { siteUrl } from "@/lib/site-url";
import type { EventType } from "@/lib/types";
import {
  cancelRegistration,
  checkIn,
  closeEvent,
  regenerateLink,
  registerEmployee,
  reopenEvent,
  updateEvent,
} from "../actions";

export const metadata: Metadata = { title: "Evento" };

type Reg = {
  id: string;
  status: RegistrationStatus;
  employee_id: string | null;
  company_id: string | null;
  guest_name: string | null;
  guest_email: string | null;
  guest_company: string | null;
  waitlist_position: number | null;
  source: string;
  forced: boolean;
  registered_at: string;
  cancelled_at: string | null;
  checked_in_at: string | null;
  subscription_id: string | null;
  employees: { full_name: string; email: string } | null;
  companies: { id: string; name: string } | null;
};

export default async function EventPage({ params }: PageProps<"/eventos/[id]">) {
  const { id } = await params;
  const { supabase } = await requireAdmin();

  const { data: event } = await supabase.from("events").select("*, event_types(name, consumes_credit)").eq("id", id).maybeSingle();
  if (!event) notFound();

  const [{ data: regsData }, { data: types }, { data: employees }, base] = await Promise.all([
    supabase
      .from("registrations")
      .select("*, employees(full_name, email), companies(id, name)")
      .eq("event_id", id)
      .order("registered_at"),
    supabase.from("event_types").select("*").order("name"),
    supabase.from("employees").select("id, full_name, companies(name)").eq("active", true).order("full_name"),
    siteUrl(),
  ]);
  const regs = (regsData ?? []) as unknown as Reg[];
  const type = event.event_types as unknown as { name: string; consumes_credit: boolean };
  const inviteUrl = `${base}/e/${event.invite_token}`;
  const isClosed = event.status === "closed";
  const isFuture = new Date(event.starts_at) > new Date();

  const occupying = regs.filter((r) => OCCUPYING_STATUSES.includes(r.status));
  const waitlist = regs.filter((r) => r.status === "waitlisted").sort((a, b) => (a.waitlist_position ?? 0) - (b.waitlist_position ?? 0));
  const cancelled = regs.filter((r) => r.status === "cancelled" || r.status === "late_cancelled");
  const attended = regs.filter((r) => r.status === "attended").length;
  const pending = regs.filter((r) => !r.employee_id && r.status !== "cancelled").length;

  // Resumen por empresa: cuántos fueron y cuántos encuentros se le descuentan
  const byCompany = new Map<string, { name: string; id?: string; people: number; attended: number; charged: number }>();
  for (const r of regs) {
    if (r.status === "waitlisted" || r.status === "cancelled") continue;
    const key = r.companies?.id ?? `guest:${r.guest_company}`;
    const row = byCompany.get(key) ?? { name: r.companies?.name ?? `${r.guest_company} (pendiente)`, id: r.companies?.id, people: 0, attended: 0, charged: 0 };
    row.people += 1;
    if (r.status === "attended") row.attended += 1;
    if (type.consumes_credit && (CHARGED_STATUSES.includes(r.status) || (!isClosed && r.status === "confirmed"))) row.charged += 1;
    byCompany.set(key, row);
  }
  const companyRows = [...byCompany.values()].sort((a, b) => b.people - a.people);

  const person = (r: Reg) => (
    <>
      <div className="font-medium">{r.employees?.full_name ?? r.guest_name}</div>
      <div className="text-xs text-stone-500">{r.employees?.email ?? r.guest_email}</div>
    </>
  );
  const company = (r: Reg) =>
    r.companies ? (
      <Link href={`/empresas/${r.companies.id}`} className="text-amber-900 hover:underline">{r.companies.name}</Link>
    ) : (
      <span>
        {r.guest_company} <Link href="/pendientes"><Badge tone="amber">Pendiente de aprobación</Badge></Link>
      </span>
    );

  return (
    <>
      <PageHeader
        title={event.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {fmtDateTime(event.starts_at)} · {event.location ?? "Sin lugar"} · {type.name}
            {!type.consumes_credit && <Badge>No descuenta encuentros</Badge>}
            <StatusBadge map={EVENT_STATUS} value={event.status} />
          </span>
        }
        actions={
          <>
            <LinkButton href={`/eventos/${id}/csv`} size="sm">Exportar CSV</LinkButton>
            {isClosed ? (
              <InlineAction action={reopenEvent} fields={{ id }} label="Reabrir" confirm="Los ausentes vuelven a confirmados. ¿Reabrir?" />
            ) : (
              event.status !== "cancelled" && (
                <InlineAction
                  action={closeEvent}
                  fields={{ id }}
                  label="Cerrar evento"
                  variant="primary"
                  confirm="Quienes no tengan check-in quedan como AUSENTES y se les descuenta el encuentro. ¿Cerrar?"
                />
              )
            )}
          </>
        }
      />

      {event.topic && <p className="-mt-4 mb-4 text-sm text-stone-600">Tema: {event.topic}</p>}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Ocupación" value={`${occupying.length} / ${event.capacity}`} tone={occupying.length >= event.capacity ? "amber" : undefined} />
        <Stat label="Lista de espera" value={waitlist.length} />
        <Stat label="Asistieron" value={attended} />
        <Stat label="Pendientes de aprobación" value={pending} tone={pending ? "amber" : undefined} />
      </div>

      {event.status === "open" && (
        <Card className="mb-4" title="Link de invitación">
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-stone-100 px-2 py-1 text-sm">{inviteUrl}</code>
            <CopyButton text={inviteUrl} label="Copiar link" />
            <InlineAction action={regenerateLink} fields={{ id }} label="Generar nuevo" variant="ghost" confirm="El link anterior deja de funcionar. ¿Continuar?" />
          </div>
          <p className="mt-2 text-xs text-stone-500">
            Cualquiera con el link se anota solo hasta llenar el cupo; después pasa a lista de espera. Cancelar con menos de 24 hs descuenta el encuentro igual.
          </p>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title={`Inscriptos (${occupying.length})`}>
            {occupying.length === 0 ? (
              <Empty>Todavía no hay inscriptos.</Empty>
            ) : (
              <Table>
                <thead><tr><Th>Persona</Th><Th>Empresa</Th><Th>Estado</Th><Th>Inscripción</Th><Th /></tr></thead>
                <tbody>
                  {occupying.map((r) => (
                    <tr key={r.id}>
                      <Td>{person(r)}</Td>
                      <Td>{company(r)}</Td>
                      <Td>
                        <StatusBadge map={REGISTRATION_STATUS} value={r.status} />
                        {r.forced && <span className="ml-1 text-xs text-stone-500">(forzado)</span>}
                      </Td>
                      <Td className="text-xs text-stone-500">{fmtDateTime(r.registered_at)} · {r.source === "link" ? "link" : "gestor"}</Td>
                      <Td>
                        <div className="flex flex-wrap justify-end gap-1">
                          {r.status === "attended" ? (
                            <InlineAction action={checkIn} fields={{ id: r.id, attended: "false" }} label="Deshacer check-in" variant="ghost" />
                          ) : (
                            <InlineAction action={checkIn} fields={{ id: r.id, attended: "true" }} label="✓ Asistió" variant="primary" />
                          )}
                          {r.status === "confirmed" && isFuture && (
                            <InlineAction action={cancelRegistration} fields={{ id: r.id }} label="Cancelar" variant="danger" confirm="Si faltan menos de 24 hs se descuenta igual. ¿Cancelar?" />
                          )}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <Card title={`Lista de espera (${waitlist.length})`}>
            {waitlist.length === 0 ? (
              <Empty>Nadie en espera.</Empty>
            ) : (
              <Table>
                <thead><tr><Th>#</Th><Th>Persona</Th><Th>Empresa</Th><Th>Anotado</Th><Th /></tr></thead>
                <tbody>
                  {waitlist.map((r) => (
                    <tr key={r.id}>
                      <Td>{r.waitlist_position}</Td>
                      <Td>{person(r)}</Td>
                      <Td>{company(r)}</Td>
                      <Td className="text-xs text-stone-500">{fmtDateTime(r.registered_at)}</Td>
                      <Td><InlineAction action={cancelRegistration} fields={{ id: r.id }} label="Quitar" variant="ghost" /></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            <p className="mt-2 text-xs text-stone-500">Cuando se libera un lugar, entra automáticamente el primero de la lista que tenga saldo.</p>
          </Card>

          {cancelled.length > 0 && (
            <Card title={`Cancelaciones (${cancelled.length})`}>
              <Table>
                <thead><tr><Th>Persona</Th><Th>Empresa</Th><Th>Estado</Th><Th>Canceló</Th></tr></thead>
                <tbody>
                  {cancelled.map((r) => (
                    <tr key={r.id}>
                      <Td>{person(r)}</Td>
                      <Td>{company(r)}</Td>
                      <Td><StatusBadge map={REGISTRATION_STATUS} value={r.status} /></Td>
                      <Td className="text-xs text-stone-500">{fmtDateTime(r.cancelled_at)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {!isClosed && event.status !== "cancelled" && (
            <Card title="Agregar invitado">
              <ActionForm action={registerEmployee} className="space-y-3">
                <input type="hidden" name="event_id" value={id} />
                <Field label="Persona">
                  <Select name="employee_id" required>
                    {(employees ?? []).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} — {(e.companies as unknown as { name: string } | null)?.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="force" /> Forzar (ignora cupo y saldo)
                </label>
                <SubmitButton>Inscribir</SubmitButton>
              </ActionForm>
            </Card>
          )}

          <Card title="Por empresa">
            {companyRows.length === 0 ? (
              <Empty>Sin datos.</Empty>
            ) : (
              <Table>
                <thead><tr><Th>Empresa</Th><Th>Pers.</Th><Th>Asist.</Th><Th>{isClosed ? "Descontado" : "A descontar"}</Th></tr></thead>
                <tbody>
                  {companyRows.map((c) => (
                    <tr key={c.name}>
                      <Td>{c.id ? <Link href={`/empresas/${c.id}`} className="text-amber-900 hover:underline">{c.name}</Link> : c.name}</Td>
                      <Td>{c.people}</Td>
                      <Td>{c.attended}</Td>
                      <Td>{type.consumes_credit ? c.charged : "—"}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <Details summary="Editar evento">
            <EventForm action={updateEvent} types={(types ?? []) as EventType[]} event={event as EventRecord} submitLabel="Guardar cambios" />
          </Details>
        </div>
      </div>
    </>
  );
}
