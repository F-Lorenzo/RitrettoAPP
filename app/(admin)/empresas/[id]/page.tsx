import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { ActionForm, InlineAction, SubmitButton } from "@/components/forms";
import { Badge, Card, Details, Empty, Field, Input, PageHeader, Select, Table, Td, Textarea, Th } from "@/components/ui";
import { BalanceSummary, SubscriptionPanel } from "@/components/subscription-panel";
import { HISTORY_SELECT, HistoryTable, type HistoryRow } from "@/components/history";
import type { Balance } from "@/lib/types";
import { deleteCompany, saveEmployee, updateCompany } from "../actions";

export const metadata: Metadata = { title: "Empresa" };

export default async function CompanyPage({ params }: PageProps<"/empresas/[id]">) {
  const { id } = await params;
  const { supabase } = await requireAdmin();

  const { data: company } = await supabase.from("company_overview").select("*").eq("id", id).maybeSingle();
  if (!company) notFound();

  const [{ data: full }, { data: employees }, { data: groups }, { data: history }, groupBalance, { data: allCompanies }] = await Promise.all([
    supabase.from("companies").select("notes").eq("id", id).single(),
    supabase.from("employees").select("*").eq("company_id", id).order("full_name"),
    supabase.from("company_groups").select("id, name").order("name"),
    supabase.from("registrations").select(HISTORY_SELECT).eq("company_id", id).order("registered_at", { ascending: false }).limit(200),
    company.group_id
      ? supabase.from("subscription_balances").select("*").eq("group_id", company.group_id).eq("status", "active").gte("end_date", new Date().toISOString().slice(0, 10)).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("companies").select("id, name").order("name"),
  ]);
  const gb = groupBalance.data as Balance | null;

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {company.name} {!company.active && <Badge>Inactiva</Badge>}
          </span>
        }
        subtitle={
          <>
            {company.group_name ? (
              <>
                Grupo <Link className="text-amber-900 hover:underline" href={`/grupos/${company.group_id}`}>{company.group_name}</Link> ·{" "}
              </>
            ) : null}
            {company.attended_count} asistencias · {company.charged_count} encuentros descontados
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {gb && (
            <Card title={`Consume del grupo ${company.group_name}`}>
              <BalanceSummary b={gb} />
              <p className="mt-2 text-xs text-stone-500">
                Mientras el grupo tenga una suscripción vigente, las asistencias de esta empresa se descuentan de ahí.
              </p>
            </Card>
          )}
          <SubscriptionPanel supabase={supabase} holderType="company" holderId={id} />

          <Card title={`Empleados (${employees?.length ?? 0})`}>
            {!employees?.length ? (
              <Empty>Sin empleados.</Empty>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Nombre</Th>
                    <Th>Email</Th>
                    <Th>Teléfono</Th>
                    <Th>Cargo</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e) => (
                    <tr key={e.id} className={e.active ? "" : "opacity-50"}>
                      <Td className="font-medium">{e.full_name}</Td>
                      <Td>{e.email}</Td>
                      <Td>{e.phone ?? "—"}</Td>
                      <Td>{e.position ?? "—"}</Td>
                      <Td>
                        <Details summary="Editar">
                          <ActionForm action={saveEmployee} resetOnSuccess={false} className="space-y-2">
                            <input type="hidden" name="id" value={e.id} />
                            <Field label="Nombre"><Input name="full_name" defaultValue={e.full_name} required /></Field>
                            <Field label="Email"><Input name="email" type="email" defaultValue={e.email} required /></Field>
                            <Field label="Teléfono"><Input name="phone" defaultValue={e.phone ?? ""} /></Field>
                            <Field label="Cargo"><Input name="position" defaultValue={e.position ?? ""} /></Field>
                            <Field label="Empresa" hint="Para mover a la persona a otra empresa">
                              <Select name="company_id" defaultValue={id}>
                                {(allCompanies ?? []).map((c) => (
                                  <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                              </Select>
                            </Field>
                            <label className="flex items-center gap-2 text-sm">
                              <input type="checkbox" name="active" defaultChecked={e.active} /> Activo
                            </label>
                            <SubmitButton size="sm">Guardar</SubmitButton>
                          </ActionForm>
                        </Details>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            <div className="mt-3">
              <Details summary="+ Agregar empleado">
                <ActionForm action={saveEmployee} className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="company_id" value={id} />
                  <Field label="Nombre *"><Input name="full_name" required /></Field>
                  <Field label="Email *"><Input name="email" type="email" required /></Field>
                  <Field label="Teléfono"><Input name="phone" /></Field>
                  <Field label="Cargo"><Input name="position" /></Field>
                  <div className="sm:col-span-2"><SubmitButton>Agregar</SubmitButton></div>
                </ActionForm>
              </Details>
            </div>
          </Card>

          <Card title="Historial de eventos">
            <HistoryTable rows={(history ?? []) as unknown as HistoryRow[]} />
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Datos de la empresa">
            <ActionForm action={updateCompany} resetOnSuccess={false} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <Field label="Nombre"><Input name="name" defaultValue={company.name} required /></Field>
              <Field label="CUIT"><Input name="tax_id" defaultValue={company.tax_id ?? ""} /></Field>
              <Field label="Rubro"><Input name="industry" defaultValue={company.industry ?? ""} /></Field>
              <Field label="Grupo">
                <Select name="group_id" defaultValue={company.group_id ?? ""}>
                  <option value="">— Sin grupo —</option>
                  {(groups ?? []).map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Notas"><Textarea name="notes" defaultValue={full?.notes ?? ""} /></Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={company.active} /> Activa
              </label>
              <SubmitButton>Guardar</SubmitButton>
            </ActionForm>
          </Card>
          <div className="text-right">
            <InlineAction action={deleteCompany} fields={{ id }} label="Eliminar empresa" variant="danger" confirm="¿Eliminar la empresa y sus empleados? No se puede deshacer." />
          </div>
        </div>
      </div>
    </>
  );
}
