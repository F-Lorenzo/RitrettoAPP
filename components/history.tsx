import Link from "next/link";
import { Empty, StatusBadge, Table, Td, Th, Badge } from "@/components/ui";
import { REGISTRATION_STATUS, fmtDateTime } from "@/lib/format";
import { CHARGED_STATUSES, type RegistrationStatus } from "@/lib/domain/rules";

export type HistoryRow = {
  id: string;
  status: RegistrationStatus;
  registered_at: string;
  employees: { full_name: string } | null;
  companies: { name: string } | null;
  events: { id: string; name: string; starts_at: string; event_types: { name: string; consumes_credit: boolean } | null } | null;
};

export const HISTORY_SELECT =
  "id, status, registered_at, employees(full_name), companies(name), events(id, name, starts_at, event_types(name, consumes_credit))";

export function HistoryTable({ rows, showCompany }: { rows: HistoryRow[]; showCompany?: boolean }) {
  if (rows.length === 0) return <Empty>Todavía no participó de eventos.</Empty>;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Evento</Th>
          <Th>Fecha</Th>
          <Th>Persona</Th>
          {showCompany && <Th>Empresa</Th>}
          <Th>Estado</Th>
          <Th>Descuenta</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const charged = Boolean(r.events?.event_types?.consumes_credit) && CHARGED_STATUSES.includes(r.status);
          return (
            <tr key={r.id}>
              <Td>
                <Link href={`/eventos/${r.events?.id}`} className="text-amber-900 hover:underline">
                  {r.events?.name}
                </Link>
                <div className="text-xs text-stone-500">{r.events?.event_types?.name}</div>
              </Td>
              <Td>{fmtDateTime(r.events?.starts_at)}</Td>
              <Td>{r.employees?.full_name}</Td>
              {showCompany && <Td>{r.companies?.name}</Td>}
              <Td>
                <StatusBadge map={REGISTRATION_STATUS} value={r.status} />
              </Td>
              <Td>{charged ? <Badge tone="amber">−1</Badge> : <span className="text-stone-400">—</span>}</Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
