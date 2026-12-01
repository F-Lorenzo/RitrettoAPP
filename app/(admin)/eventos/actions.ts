"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { dbError, num, optStr, rpcResult, str } from "@/lib/actions";
import { localInputToIso } from "@/lib/format";
import type { ActionResult } from "@/lib/types";

function eventRow(fd: FormData) {
  return {
    name: str(fd, "name"),
    topic: optStr(fd, "topic"),
    description: optStr(fd, "description"),
    event_type_id: str(fd, "event_type_id"),
    starts_at: localInputToIso(str(fd, "starts_at")),
    location: optStr(fd, "location"),
    capacity: num(fd, "capacity") ?? 0,
    status: str(fd, "status") || "open",
  };
}

export async function createEvent(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const row = eventRow(fd);
  if (!row.name || !str(fd, "starts_at") || row.capacity < 1) return { ok: false, message: "Completá nombre, fecha y cupo." };
  const { data, error } = await supabase.from("events").insert(row).select("id").single();
  if (error) return dbError(error);

  // Invitados cargados al crear el evento
  const invitees = fd.getAll("employee_ids").map(String).filter(Boolean);
  for (const employeeId of invitees) {
    await supabase.rpc("admin_register", { p_event_id: data.id, p_employee_id: employeeId, p_force: false });
  }
  revalidatePath("/", "layout");
  redirect(`/eventos/${data.id}`);
}

export async function updateEvent(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("events").update(eventRow(fd)).eq("id", str(fd, "id"));
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Evento actualizado." };
}

export async function registerEmployee(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_register", {
    p_event_id: str(fd, "event_id"),
    p_employee_id: str(fd, "employee_id"),
    p_force: fd.get("force") === "on",
  });
  const result = rpcResult(data, error);
  if (result?.canForce) result.message += " Tildá “Forzar” para inscribirlo igual.";
  if (result?.ok) revalidatePath("/", "layout");
  return result;
}

export async function cancelRegistration(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_cancel_registration", { p_registration_id: str(fd, "id") });
  revalidatePath("/", "layout");
  return rpcResult(data, error);
}

export async function checkIn(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_check_in", {
    p_registration_id: str(fd, "id"),
    p_attended: str(fd, "attended") === "true",
  });
  revalidatePath("/", "layout");
  return rpcResult(data, error);
}

export async function closeEvent(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_close_event", { p_event_id: str(fd, "id") });
  revalidatePath("/", "layout");
  return rpcResult(data, error);
}

export async function reopenEvent(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_reopen_event", { p_event_id: str(fd, "id") });
  revalidatePath("/", "layout");
  return rpcResult(data, error);
}

export async function setEventStatus(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("events").update({ status: str(fd, "status") }).eq("id", str(fd, "id"));
  revalidatePath("/", "layout");
  return dbError(error);
}

export async function regenerateLink(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from("events")
    .update({ invite_token: crypto.randomUUID().replaceAll("-", "") })
    .eq("id", str(fd, "id"));
  revalidatePath("/", "layout");
  return dbError(error);
}
