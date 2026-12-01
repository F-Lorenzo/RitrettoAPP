"use server";

import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/actions";

export type PublicRegisterState = {
  ok: boolean;
  message: string;
  status?: "confirmed" | "waitlisted";
  needsDetails?: boolean;
  needsApproval?: boolean;
  cancelToken?: string;
  email?: string;
} | null;

export async function publicRegister(_prev: PublicRegisterState, fd: FormData): Promise<PublicRegisterState> {
  const supabase = await createClient();
  const email = str(fd, "email");
  const { data, error } = await supabase.rpc("public_register", {
    p_token: str(fd, "token"),
    p_email: email,
    p_full_name: str(fd, "full_name") || null,
    p_company: str(fd, "company") || null,
    p_phone: str(fd, "phone") || null,
  });
  if (error) return { ok: false, message: "No pudimos procesar la inscripción. Probá de nuevo en un momento.", email };
  const r = data as Record<string, unknown>;
  return {
    ok: Boolean(r.ok),
    message: String(r.message ?? ""),
    status: r.status as "confirmed" | "waitlisted" | undefined,
    needsDetails: Boolean(r.needs_details),
    needsApproval: Boolean(r.needs_approval),
    cancelToken: r.cancel_token as string | undefined,
    email,
  };
}

export async function publicCancel(_prev: { ok: boolean; message: string } | null, fd: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_cancel", { p_cancel_token: str(fd, "token") });
  if (error) return { ok: false, message: "No pudimos cancelar. Probá de nuevo." };
  const r = data as { ok: boolean; message: string };
  return { ok: r.ok, message: r.message };
}
