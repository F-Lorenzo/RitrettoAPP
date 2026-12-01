import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { ActionForm, InlineAction, SubmitButton } from "@/components/forms";
import { Card, Empty, Field, Input, PageHeader, Select, Table, Td, Th } from "@/components/ui";
import { SubscriptionPanel } from "@/components/subscription-panel";
import { HISTORY_SELECT, HistoryTable, type HistoryRow } from "@/components/history";
import { deleteGroup, setCompanyGroup, updateGroup } from "../actions";

export const metadata: Metadata = { title: "Grupo" };

export default async function GroupPage({ params }: PageProps<"/grupos/[id]">) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: group } = await supabase.from("company_groups").select("*").eq("id", id).maybeSingle();
  if (!group) notFound();

  const [{ data: members }, { data: others }] = await Promise.all([
    supabase.from("company_overview").select("*").eq("group_id", id).order("name"),
    supabase.from("companies").select("id, name").is("group_id", null).order("name"),
  ]);
  const memberIds = (members ?? []).map((m) => m.id);
  const { data: history } = memberIds.length
    ? await supabase.from("registrations").select(HISTORY_SELECT).in("company_id", memberIds).order("registered_at", { ascending: false }).limit(200)
    : { data: [] };

  return (
    <>
      <PageHeader title={group.name} subtitle="Las empresas del grupo descuentan de la suscripción del grupo." />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <SubscriptionPanel supabase={supabase} holderType="group" holderId={id} />
          <Card title="Historial de eventos del grupo">
            <HistoryTable rows={(history ?? []) as unknown as HistoryRow[]} showCompany />
          </Card>
        </div>
        <div className="space-y-4">
          <Card title={`Empresas (${members?.length ?? 0})`}>
            {!members?.length ? (
              <Empty>Sin empresas.</Empty>
            ) : (
              <Table>
                <thead><tr><Th>Empresa</Th><Th>Asist.</Th><Th /></tr></thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <Td><Link href={`/empresas/${m.id}`} className="text-amber-900 hover:underline">{m.name}</Link></Td>
                      <Td>{m.attended_count}</Td>
                      <Td>
                        <InlineAction action={setCompanyGroup} fields={{ company_id: m.id, group_id: "" }} label="Quitar" variant="ghost" confirm={`¿Quitar ${m.name} del grupo?`} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            <ActionForm action={setCompanyGroup} className="mt-3 flex items-end gap-2">
              <input type="hidden" name="group_id" value={id} />
              <Field label="Agregar empresa" className="flex-1">
                <Select name="company_id" required>
                  {(others ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </Field>
              <SubmitButton size="sm">Agregar</SubmitButton>
            </ActionForm>
          </Card>
          <Card title="Datos del grupo">
            <ActionForm action={updateGroup} resetOnSuccess={false} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <Field label="Nombre"><Input name="name" defaultValue={group.name} required /></Field>
              <Field label="Notas"><Input name="notes" defaultValue={group.notes ?? ""} /></Field>
              <SubmitButton>Guardar</SubmitButton>
            </ActionForm>
          </Card>
          <div className="text-right">
            <InlineAction action={deleteGroup} fields={{ id }} label="Eliminar grupo" variant="danger" confirm="¿Eliminar el grupo? Las empresas quedan sin grupo." />
          </div>
        </div>
      </div>
    </>
  );
}
