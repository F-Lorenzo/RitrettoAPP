import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { BalancesTable } from "@/components/subscription-panel";
import { Card, Empty, LinkButton, PageHeader, Stat, StatusBadge, Table, Td, Th } from "@/components/ui";
import { EVENT_STATUS, fmtDateTime, fmtMoney } from "@/lib/format";
import { subscriptionAlerts } from "@/lib/domain/rules";
import type { Balance } from "@/lib/types";

export const metadata: Metadata = { title: "Panel" };

export default async function PanelPage() {
  const { supabase } = await requireAdmin();
  const now = new Date();

  const [{ data: balanceData }, { data: companies }, { data: events }, { count: pending }] = await Promise.all([
    supabase.from("subscription_balances").select("*").eq("status", "active").order("end_date"),
    supabase.from("company_overview").select("id, name, active, employees_count, current_subscription_id, attended_count, charged_count").order("attended_count", { ascending: false }),
    supabase
      .from("events")
      .select("id, name, starts_at, capacity, status, registrations(status)")
      .gte("starts_at", now.toISOString())
      .neq("status", "cancelled")
      .order("starts_at")
      .limit(6),
    supabase.from("registrations").select("id", { count: "exact", head: true }).is("employee_id", null).in("status", ["confirmed", "waitlisted"]),
  ]);

  const balances = (balanceData ?? []) as Balance[];
  // Una vencida solo importa si ese titular no tiene otra suscripción vigente.
  const holderKey = (b: Balance) => b.company_id ?? b.group_id;
  const holdersWithCurrent = new Set(balances.filter((b) => b.effective_status === "active").map(holderKey));
  const relevant = balances.filter((b) => b.effective_status === "active" || !holdersWithCurrent.has(holderKey(b)));

  const withAlerts = relevant.map((b) => ({ b, alerts: subscriptionAlerts(b) }));
  const running = withAlerts
    .filter(({ alerts }) => alerts.some((a) => ["sin_saldo", "poco_saldo", "por_vencer", "vencida"].includes(a)))
    .map(({ b }) => b)
    .sort((a, b) => (a.available ?? 999) - (b.available ?? 999) || a.days_left - b.days_left);
  const unpaid = relevant.filter((b) => b.payment_status !== "paid").sort((a, b) => b.price - b.paid - (a.price - a.paid));
  const debt = unpaid.reduce((acc, b) => acc + (Number(b.price) - Number(b.paid)), 0);
  const activeCount = balances.filter((b) => b.effective_status === "active").length;
  const withoutSub = (companies ?? []).filter((c) => c.active && !c.current_subscription_id);

  return (
    <>
      <PageHeader
        title="Panel de gestión"
        subtitle={new Intl.DateTimeFormat("es-AR", { dateStyle: "full", timeZone: "America/Argentina/Buenos_Aires" }).format(now)}
        actions={<LinkButton href="/eventos" variant="primary">Nuevo evento</LinkButton>}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Suscripciones vigentes" value={activeCount} />
        <Stat label="Por quedarse sin saldo / vencer" value={running.length} tone={running.length ? "amber" : undefined} />
        <Stat label="Impagas o parciales" value={unpaid.length} hint={`Saldo a cobrar ${fmtMoney(debt)}`} tone={unpaid.length ? "red" : undefined} />
        <Stat label="Empresas sin suscripción" value={withoutSub.length} tone={withoutSub.length ? "amber" : undefined} />
        <Stat label="Pendientes de aprobación" value={pending ?? 0} hint={pending ? <Link href="/pendientes" className="text-amber-900 underline">Revisar</Link> : undefined} tone={pending ? "amber" : undefined} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="⚠️ Por quedarse sin suscripción" className="xl:col-span-2">
          <BalancesTable rows={running} />
        </Card>

        <Card title="💸 Pagos pendientes">
          <BalancesTable rows={unpaid} />
        </Card>

        <Card title="📅 Próximos eventos" actions={<Link href="/eventos" className="text-xs text-amber-900 hover:underline">Ver todos</Link>}>
          {!events?.length ? (
            <Empty>No hay eventos próximos.</Empty>
          ) : (
            <Table>
              <thead><tr><Th>Evento</Th><Th>Fecha</Th><Th>Ocupación</Th><Th>Espera</Th><Th /></tr></thead>
              <tbody>
                {events.map((e) => {
                  const regs = (e.registrations ?? []) as { status: string }[];
                  const occ = regs.filter((r) => ["confirmed", "attended", "no_show"].includes(r.status)).length;
                  const wait = regs.filter((r) => r.status === "waitlisted").length;
                  return (
                    <tr key={e.id}>
                      <Td><Link href={`/eventos/${e.id}`} className="font-medium text-amber-900 hover:underline">{e.name}</Link></Td>
                      <Td>{fmtDateTime(e.starts_at)}</Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded bg-stone-200">
                            <div className="h-full bg-amber-700" style={{ width: `${Math.min(100, (occ / e.capacity) * 100)}%` }} />
                          </div>
                          {occ}/{e.capacity}
                        </div>
                      </Td>
                      <Td>{wait || "—"}</Td>
                      <Td><StatusBadge map={EVENT_STATUS} value={e.status} /></Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card title="🏆 Asistencias por empresa">
          {!companies?.length ? (
            <Empty>Sin empresas.</Empty>
          ) : (
            <Table>
              <thead><tr><Th>Empresa</Th><Th>Asistencias</Th><Th>Descontados</Th></tr></thead>
              <tbody>
                {companies.filter((c) => c.attended_count > 0 || c.charged_count > 0).slice(0, 15).map((c) => (
                  <tr key={c.id}>
                    <Td><Link href={`/empresas/${c.id}`} className="text-amber-900 hover:underline">{c.name}</Link></Td>
                    <Td>{c.attended_count}</Td>
                    <Td>{c.charged_count}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card title="Empresas activas sin suscripción vigente">
          {!withoutSub.length ? (
            <Empty>Todas tienen suscripción.</Empty>
          ) : (
            <ul className="flex flex-wrap gap-2 text-sm">
              {withoutSub.map((c) => (
                <li key={c.id}>
                  <Link href={`/empresas/${c.id}`} className="rounded-full border border-stone-200 px-3 py-1 hover:bg-stone-50">{c.name}</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
