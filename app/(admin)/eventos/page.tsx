import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Badge, Card, Details, Empty, Field, LinkButton, PageHeader, Select, StatusBadge, Table, Td, Th } from "@/components/ui";
import { EventForm } from "@/components/event-form";
import { EVENT_STATUS, fmtDateTime } from "@/lib/format";
import type { EventType } from "@/lib/types";
import { createEvent } from "./actions";

export const metadata: Metadata = { title: "Eventos" };

export default async function EventsPage({ searchParams }: PageProps<"/eventos">) {
  const { supabase } = await requireAdmin();
  const { ver } = await searchParams;
  const past = ver === "pasados";
  const now = new Date().toISOString();

  let q = supabase.from("events").select("*, event_types(name, consumes_credit), registrations(status)");
  q = past ? q.lt("starts_at", now).order("starts_at", { ascending: false }).limit(100) : q.gte("starts_at", now).order("starts_at");
  const [{ data: events }, { data: types }, { data: employees }] = await Promise.all([
    q,
    supabase.from("event_types").select("*").eq("active", true).order("name"),
    supabase.from("employees").select("id, full_name, companies(name)").eq("active", true).order("full_name"),
  ]);

  return (
    <>
      <PageHeader
        title="Eventos"
        actions={
          <>
            <LinkButton href="/eventos" variant={past ? "secondary" : "primary"} size="sm">Próximos</LinkButton>
            <LinkButton href="/eventos?ver=pasados" variant={past ? "primary" : "secondary"} size="sm">Pasados</LinkButton>
          </>
        }
      />
      <div className="mb-4">
        <Details summary="+ Nuevo evento">
          <EventForm
            action={createEvent}
            types={(types ?? []) as EventType[]}
            submitLabel="Crear evento"
            extra={
              <Field label="Invitados (opcional)" hint="Ctrl/Cmd + clic para elegir varios. También podés sumarlos después o compartir el link." className="sm:col-span-2">
                <Select name="employee_ids" multiple className="h-40">
                  {(employees ?? []).map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name} — {(e.companies as unknown as { name: string } | null)?.name}
                    </option>
                  ))}
                </Select>
              </Field>
            }
          />
        </Details>
      </div>
      <Card>
        {!events?.length ? (
          <Empty>No hay eventos {past ? "pasados" : "próximos"}.</Empty>
        ) : (
          <Table>
            <thead>
              <tr><Th>Evento</Th><Th>Fecha</Th><Th>Tipo</Th><Th>Ocupación</Th><Th>Espera</Th><Th>Estado</Th></tr>
            </thead>
            <tbody>
              {events.map((e) => {
                const regs = (e.registrations ?? []) as { status: string }[];
                const occupied = regs.filter((r) => ["confirmed", "attended", "no_show"].includes(r.status)).length;
                const waiting = regs.filter((r) => r.status === "waitlisted").length;
                const type = e.event_types as unknown as { name: string; consumes_credit: boolean } | null;
                return (
                  <tr key={e.id}>
                    <Td>
                      <Link href={`/eventos/${e.id}`} className="font-medium text-amber-900 hover:underline">{e.name}</Link>
                      {e.topic && <div className="text-xs text-stone-500">{e.topic}</div>}
                    </Td>
                    <Td>{fmtDateTime(e.starts_at)}</Td>
                    <Td>
                      {type?.name} {!type?.consumes_credit && <Badge>no descuenta</Badge>}
                    </Td>
                    <Td>
                      <span className={occupied >= e.capacity ? "font-semibold text-rose-700" : ""}>{occupied}</span> / {e.capacity}
                    </Td>
                    <Td>{waiting || "—"}</Td>
                    <Td><StatusBadge map={EVENT_STATUS} value={e.status} /></Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
