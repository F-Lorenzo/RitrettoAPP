"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { dbError, num, optStr, str } from "@/lib/actions";
import type { ActionResult } from "@/lib/types";

export async function savePlan(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const id = optStr(fd, "id");
  const kind = str(fd, "kind") === "unlimited" ? "unlimited" : "credits";
  const row = {
    code: str(fd, "code").toUpperCase(),
    name: str(fd, "name"),
    kind,
    credits: kind === "credits" ? num(fd, "credits") : null,
    price: num(fd, "price") ?? 0,
    validity_months: num(fd, "validity_months") ?? 12,
    sort_order: num(fd, "sort_order") ?? 0,
    active: id ? fd.get("active") === "on" : true,
  };
  if (!row.code || !row.name) return { ok: false, message: "Código y nombre son obligatorios." };
  if (kind === "credits" && (!row.credits || row.credits < 1)) return { ok: false, message: "Indicá la cantidad de encuentros." };
  const { error } = id ? await supabase.from("plans").update(row).eq("id", id) : await supabase.from("plans").insert(row);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Plan guardado." };
}

export async function saveEventType(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const id = optStr(fd, "id");
  const row = { name: str(fd, "name"), consumes_credit: fd.get("consumes_credit") === "on", active: id ? fd.get("active") === "on" : true };
  if (!row.name) return { ok: false, message: "El nombre es obligatorio." };
  const { error } = id ? await supabase.from("event_types").update(row).eq("id", id) : await supabase.from("event_types").insert(row);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Tipo guardado." };
}
