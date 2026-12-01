import { requireAdmin } from "@/lib/auth";
import { REGISTRATION_STATUS, fmtDateTime } from "@/lib/format";

function csvCell(value: unknown) {
  const s = String(value ?? "");
  return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export async function GET(_req: Request, ctx: RouteContext<"/eventos/[id]/csv">) {
  const { id } = await ctx.params;
  const { supabase } = await requireAdmin();
  const { data: event } = await supabase.from("events").select("name, starts_at").eq("id", id).single();
  const { data } = await supabase
    .from("registrations")
    .select("status, registered_at, cancelled_at, checked_in_at, guest_name, guest_email, guest_company, employees(full_name, email, phone), companies(name)")
    .eq("event_id", id)
    .order("registered_at");

  const header = ["Nombre", "Email", "Teléfono", "Empresa", "Estado", "Inscripción", "Cancelación", "Check-in"];
  const lines = (data ?? []).map((r) => {
    const emp = r.employees as unknown as { full_name: string; email: string; phone: string | null } | null;
    const comp = r.companies as unknown as { name: string } | null;
    return [
      emp?.full_name ?? r.guest_name,
      emp?.email ?? r.guest_email,
      emp?.phone ?? "",
      comp?.name ?? `${r.guest_company} (pendiente)`,
      REGISTRATION_STATUS[r.status]?.label ?? r.status,
      fmtDateTime(r.registered_at),
      r.cancelled_at ? fmtDateTime(r.cancelled_at) : "",
      r.checked_in_at ? fmtDateTime(r.checked_in_at) : "",
    ]
      .map(csvCell)
      .join(",");
  });
  const body = "﻿" + [header.join(","), ...lines].join("\n");
  const filename = `${(event?.name ?? "evento").replace(/[^\w-]+/g, "_")}.csv`;
  return new Response(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` },
  });
}
