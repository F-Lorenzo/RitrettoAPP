import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Details, Empty, Field, Input, PageHeader, Select, StatusBadge, Table, Td, Th } from "@/components/ui";
import { ALERT_LABEL, PAYMENT_STATUS, fmtDate } from "@/lib/format";
import { subscriptionAlerts } from "@/lib/domain/rules";
import type { Balance } from "@/lib/types";
import { createCompany } from "./actions";

export const metadata: Metadata = { title: "Empresas" };

export default async function CompaniesPage({ searchParams }: PageProps<"/empresas">) {
  const { supabase } = await requireAdmin();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";

  let query = supabase.from("company_overview").select("*").order("name");
  if (search) query = query.ilike("name", `%${search}%`);
  const [{ data: companies }, { data: groups }, { data: balances }] = await Promise.all([
    query,
    supabase.from("company_groups").select("id, name").order("name"),
    supabase.from("subscription_balances").select("*").eq("status", "active"),
  ]);
  const byId = new Map(((balances ?? []) as Balance[]).map((b) => [b.subscription_id, b]));

  return (
    <>
      <PageHeader title="Empresas" subtitle="Toda persona pertenece a una empresa, aunque sea unipersonal." />
      <div className="mb-4">
        <Details summary="+ Nueva empresa">
          <ActionForm action={createCompany} className="grid gap-3 sm:grid-cols-3">
            <Field label="Nombre *">
              <Input name="name" required />
            </Field>
            <Field label="CUIT">
              <Input name="tax_id" />
            </Field>
            <Field label="Rubro">
              <Input name="industry" />
            </Field>
            <Field label="Grupo (opcional)">
              <Select name="group_id" defaultValue="">
                <option value="">— Sin grupo —</option>
                {(groups ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Primer empleado: nombre">
              <Input name="employee_name" />
            </Field>
            <Field label="Primer empleado: email">
              <Input name="employee_email" type="email" />
            </Field>
            <div className="sm:col-span-3">
              <SubmitButton>Crear empresa</SubmitButton>
            </div>
          </ActionForm>
        </Details>
      </div>
      <Card
        actions={
          <form className="flex gap-2">
            <Input name="q" defaultValue={search} placeholder="Buscar empresa…" className="w-56" />
          </form>
        }
        title={`${companies?.length ?? 0} empresas`}
      >
        {!companies?.length ? (
          <Empty>No hay empresas{search && " con ese nombre"}.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Empresa</Th>
                <Th>Grupo</Th>
                <Th>Empleados</Th>
                <Th>Plan</Th>
                <Th>Disponibles</Th>
                <Th>Asistencias</Th>
                <Th>Pago</Th>
                <Th>Alertas</Th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => {
                const b = c.current_subscription_id ? byId.get(c.current_subscription_id) : undefined;
                return (
                  <tr key={c.id} className={c.active ? "" : "opacity-50"}>
                    <Td>
                      <Link href={`/empresas/${c.id}`} className="font-medium text-amber-900 hover:underline">
                        {c.name}
                      </Link>
                    </Td>
                    <Td>{c.group_name ? <Link href={`/grupos/${c.group_id}`} className="hover:underline">{c.group_name}</Link> : "—"}</Td>
                    <Td>{c.employees_count}</Td>
                    <Td>
                      {b ? (
                        <>
                          {b.plan_name}
                          {b.holder_type === "group" && <span className="ml-1 text-xs text-stone-500">(grupo)</span>}
                        </>
                      ) : (
                        <Badge tone="red">Sin suscripción</Badge>
                      )}
                    </Td>
                    <Td>{b ? (b.available === null ? "∞" : b.available) : "—"}</Td>
                    <Td>
                      {c.attended_count}
                      {c.last_attended_at && <div className="text-xs text-stone-500">últ. {fmtDate(c.last_attended_at)}</div>}
                    </Td>
                    <Td>{b && <StatusBadge map={PAYMENT_STATUS} value={b.payment_status} />}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {b && subscriptionAlerts(b).filter((a) => a !== "impaga" && a !== "pago_parcial").map((a) => <StatusBadge key={a} map={ALERT_LABEL} value={a} />)}
                      </div>
                    </Td>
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
