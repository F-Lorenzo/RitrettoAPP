"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { dbError, optStr, str } from "@/lib/actions";
import type { ActionResult } from "@/lib/types";

export async function createCompany(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const name = str(fd, "name");
  if (!name) return { ok: false, message: "El nombre es obligatorio." };

  const { data, error } = await supabase
    .from("companies")
    .insert({ name, tax_id: optStr(fd, "tax_id"), industry: optStr(fd, "industry"), group_id: optStr(fd, "group_id") })
    .select("id")
    .single();
  if (error) return dbError(error);

  // Primer empleado opcional (empresas unipersonales)
  const empName = str(fd, "employee_name");
  const empEmail = str(fd, "employee_email").toLowerCase();
  if (empName && empEmail) {
    const { error: empError } = await supabase
      .from("employees")
      .insert({ company_id: data.id, full_name: empName, email: empEmail, phone: optStr(fd, "employee_phone") });
    if (empError) {
      revalidatePath("/empresas");
      return { ok: false, message: `Empresa creada, pero el empleado no: ${dbError(empError)?.message}` };
    }
  }
  revalidatePath("/", "layout");
  redirect(`/empresas/${data.id}`);
}

export async function updateCompany(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from("companies")
    .update({
      name: str(fd, "name"),
      tax_id: optStr(fd, "tax_id"),
      industry: optStr(fd, "industry"),
      group_id: optStr(fd, "group_id"),
      notes: optStr(fd, "notes"),
      active: fd.get("active") === "on",
    })
    .eq("id", str(fd, "id"));
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Datos guardados." };
}

export async function deleteCompany(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const id = str(fd, "id");
  const { count } = await supabase.from("registrations").select("id", { count: "exact", head: true }).eq("company_id", id);
  if (count) return { ok: false, message: "Tiene inscripciones a eventos: desactivala en lugar de borrarla." };
  await supabase.from("employees").delete().eq("company_id", id);
  const { error } = await supabase.from("companies").delete().eq("id", id);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  redirect("/empresas");
}

export async function saveEmployee(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const id = optStr(fd, "id");
  const row = {
    company_id: str(fd, "company_id"),
    full_name: str(fd, "full_name"),
    email: str(fd, "email").toLowerCase(),
    phone: optStr(fd, "phone"),
    position: optStr(fd, "position"),
    active: id ? fd.get("active") === "on" : true,
  };
  if (!row.full_name || !row.email) return { ok: false, message: "Nombre y email son obligatorios." };
  const { error } = id
    ? await supabase.from("employees").update(row).eq("id", id)
    : await supabase.from("employees").insert(row);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Empleado actualizado." : "Empleado agregado." };
}
