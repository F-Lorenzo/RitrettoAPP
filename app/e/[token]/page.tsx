import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PublicShell } from "@/components/public-shell";
import { fmtDateTime } from "@/lib/format";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Inscripción", robots: { index: false } };

export default async function InvitePage({ params }: PageProps<"/e/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_event_info", { p_token: token });
  const event = (data as Array<{
    name: string; topic: string | null; description: string | null; starts_at: string; location: string | null;
    capacity: number; occupied: number; waitlisted: number; status: string; type_name: string; consumes_credit: boolean;
  }> | null)?.[0];

  if (!event) {
    return (
      <PublicShell>
        <h1 className="text-xl font-semibold">Link no válido</h1>
        <p className="mt-2 text-sm text-stone-600">Este link de invitación no existe o ya no está activo. Consultá con el organizador.</p>
      </PublicShell>
    );
  }

  const open = event.status === "open" && new Date(event.starts_at) > new Date();
  const free = Math.max(event.capacity - event.occupied, 0);

  return (
    <PublicShell>
      <p className="text-xs font-medium uppercase tracking-wide text-amber-800">{event.type_name}</p>
      <h1 className="mt-1 text-2xl font-semibold">{event.name}</h1>
      {event.topic && <p className="mt-1 text-stone-700">{event.topic}</p>}
      <dl className="mt-4 space-y-1 text-sm text-stone-600">
        <div>📅 {fmtDateTime(event.starts_at)}</div>
        {event.location && <div>📍 {event.location}</div>}
        <div>🪑 {free > 0 ? `${free} lugar${free === 1 ? "" : "es"} disponible${free === 1 ? "" : "s"}` : "Cupo completo — podés anotarte en lista de espera"}</div>
      </dl>
      {event.description && <p className="mt-4 whitespace-pre-line text-sm text-stone-700">{event.description}</p>}
      <hr className="my-6 border-stone-200" />
      {open ? (
        <RegisterForm token={token} full={free === 0} />
      ) : (
        <p className="text-sm text-stone-600">Las inscripciones para este evento están cerradas.</p>
      )}
      {open && event.consumes_credit && (
        <p className="mt-4 text-xs text-stone-500">
          Este encuentro se descuenta de la suscripción de tu empresa. Podés cancelar sin cargo hasta 24 hs antes; después se descuenta igual.
        </p>
      )}
    </PublicShell>
  );
}
