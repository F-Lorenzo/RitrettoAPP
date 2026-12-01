import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PublicShell } from "@/components/public-shell";
import { REGISTRATION_STATUS, fmtDateTime } from "@/lib/format";
import { CancelForm } from "./cancel-form";

export const metadata: Metadata = { title: "Mi inscripción", robots: { index: false } };

export default async function CancelPage({ params }: PageProps<"/cancelar/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_registration_info", { p_cancel_token: token });
  const reg = (data as Array<{
    event_name: string; starts_at: string; location: string | null; person_name: string; company_name: string;
    status: string; waitlist_position: number | null; late_cancel_from: string;
  }> | null)?.[0];

  if (!reg) {
    return (
      <PublicShell>
        <h1 className="text-xl font-semibold">Link no válido</h1>
        <p className="mt-2 text-sm text-stone-600">No encontramos esta inscripción.</p>
      </PublicShell>
    );
  }

  const canCancel = (reg.status === "confirmed" || reg.status === "waitlisted") && new Date(reg.starts_at) > new Date();
  const late = reg.status === "confirmed" && new Date() > new Date(reg.late_cancel_from);

  return (
    <PublicShell>
      <h1 className="text-xl font-semibold">{reg.event_name}</h1>
      <p className="mt-1 text-sm text-stone-600">📅 {fmtDateTime(reg.starts_at)}{reg.location && ` · 📍 ${reg.location}`}</p>
      <p className="mt-4 text-sm">
        {reg.person_name} ({reg.company_name}) — estado:{" "}
        <strong>{REGISTRATION_STATUS[reg.status]?.label ?? reg.status}</strong>
        {reg.waitlist_position && ` (posición ${reg.waitlist_position})`}
      </p>
      {canCancel && (
        <div className="mt-6">
          {late ? (
            <p className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
              Faltan menos de 24 hs: si cancelás, el encuentro se descuenta igual de tu suscripción y tu lugar pasa a otra persona.
            </p>
          ) : (
            <p className="mb-3 text-sm text-stone-600">
              Podés cancelar sin cargo hasta el {fmtDateTime(reg.late_cancel_from)}.
            </p>
          )}
          <CancelForm token={token} />
        </div>
      )}
    </PublicShell>
  );
}
