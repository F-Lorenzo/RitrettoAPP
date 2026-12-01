"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { dbError, optStr, str } from "@/lib/actions";
import type { ActionResult } from "@/lib/types";

export async function createGroup(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const name = str(fd, "name");
  if (!name) return { ok: false, message: "El nombre es obligatorio." };
  const { data, error } = await supabase.from("company_groups").insert({ name, notes: optStr(fd, "notes") }).select("id").single();
  if (error) return dbError(error);
  const companyIds = fd.getAll("company_ids").map(String).filter(Boolean);
  if (companyIds.length) await supabase.from("companies").update({ group_id: data.id }).in("id", companyIds);
  revalidatePath("/", "layout");
  redirect(`/grupos/${data.id}`);
}

export async function updateGroup(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("company_groups").update({ name: str(fd, "name"), notes: optStr(fd, "notes") }).eq("id", str(fd, "id"));
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Guardado." };
}

export async function setCompanyGroup(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("companies").update({ group_id: optStr(fd, "group_id") }).eq("id", str(fd, "company_id"));
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Listo." };
}

export async function deleteGroup(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const id = str(fd, "id");
  const { count } = await supabase.from("subscriptions").select("id", { count: "exact", head: true }).eq("group_id", id);
  if (count) return { ok: false, message: "El grupo tiene suscripciones; no se puede borrar." };
  const { error } = await supabase.from("company_groups").delete().eq("id", id);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  redirect("/grupos");
}
