import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { BalancesTable } from "@/components/subscription-panel";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import type { Balance } from "@/lib/types";

export const metadata: Metadata = { title: "Suscripciones" };

const FILTERS = {
  vigentes: "Activas",
  todas: "Todas",
} as const;

export default async function SubscriptionsPage({ searchParams }: PageProps<"/suscripciones">) {
  const { supabase } = await requireAdmin();
  const { f } = await searchParams;
  const filter = f === "todas" ? "todas" : "vigentes";
  let q = supabase.from("subscription_balances").select("*").order("end_date");
  if (filter === "vigentes") q = q.eq("status", "active");
  const { data } = await q;
  return (
    <>
      <PageHeader
        title="Suscripciones"
        subtitle="Saldo, pagos y vencimiento de cada empresa o grupo. Para crear una, entrá a la empresa o grupo."
        actions={Object.entries(FILTERS).map(([k, label]) => (
          <LinkButton key={k} href={`/suscripciones?f=${k}`} variant={k === filter ? "primary" : "secondary"} size="sm">
            {label}
          </LinkButton>
        ))}
      />
      <Card>
        <BalancesTable rows={(data ?? []) as Balance[]} />
      </Card>
    </>
  );
}
