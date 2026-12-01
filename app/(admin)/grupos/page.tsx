import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Details, Empty, Field, Input, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import type { Balance } from "@/lib/types";
import { createGroup } from "./actions";

export const metadata: Metadata = { title: "Grupos" };

export default async function GroupsPage() {
  const { supabase } = await requireAdmin();
  const [{ data: groups }, { data: companies }, { data: balances }] = await Promise.all([
    supabase.from("company_groups").select("id, name, companies(id, name)").order("name"),
    supabase.from("companies").select("id, name, group_id").order("name"),
    supabase.from("subscription_balances").select("*").not("group_id", "is", null).eq("status", "active"),
  ]);
  const current = new Map(((balances ?? []) as Balance[]).filter((b) => b.effective_status === "active").map((b) => [b.group_id, b]));

  return (
    <>
      <PageHeader title="Grupos de empresas" subtitle="Empresas de un mismo dueño que comparten la misma bolsa de encuentros." />
      <div className="mb-4">
        <Details summary="+ Nuevo grupo">
          <ActionForm action={createGroup} className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre *"><Input name="name" required placeholder="Ej.: Grupo Pérez" /></Field>
            <Field label="Notas"><Input name="notes" /></Field>
            <Field label="Empresas del grupo" hint="Ctrl/Cmd + clic para elegir varias" className="sm:col-span-2">
              <Select name="company_ids" multiple className="h-40">
                {(companies ?? []).filter((c) => !c.group_id).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <div className="sm:col-span-2"><SubmitButton>Crear grupo</SubmitButton></div>
          </ActionForm>
        </Details>
      </div>
      <Card>
        {!groups?.length ? (
          <Empty>No hay grupos.</Empty>
        ) : (
          <Table>
            <thead>
              <tr><Th>Grupo</Th><Th>Empresas</Th><Th>Plan</Th><Th>Disponibles</Th></tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const b = current.get(g.id);
                return (
                  <tr key={g.id}>
                    <Td><Link href={`/grupos/${g.id}`} className="font-medium text-amber-900 hover:underline">{g.name}</Link></Td>
                    <Td>{g.companies.map((c) => c.name).join(", ") || "—"}</Td>
                    <Td>{b?.plan_name ?? "Sin suscripción"}</Td>
                    <Td>{b ? (b.available === null ? "∞" : b.available) : "—"}</Td>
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
