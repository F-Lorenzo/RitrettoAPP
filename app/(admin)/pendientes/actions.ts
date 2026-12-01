"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { dbError, optStr, rpcResult, str } from "@/lib/actions";
import type { ActionResult } from "@/lib/types";

export async function approveRegistration(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const email = str(fd, "email").toLowerCase();
  const fullName = str(fd, "full_name");
  let companyId = str(fd, "company_id");

  let { data: employee } = await supabase.from("employees").select("id").eq("email", email).maybeSingle();
  if (!employee) {
    if (companyId === "__new__") {
      const name = str(fd, "new_company");
      if (!name) return { ok: false, message: "Indicá el nombre de la empresa nueva." };
      const { data: company, error } = await supabase.from("companies").insert({ name }).select("id").single();
      if (error) return dbError(error);
      companyId = company.id;
    }
    const { data: created, error } = await supabase
      .from("employees")
      .insert({ company_id: companyId, full_name: fullName, email, phone: optStr(fd, "phone") })
      .select("id")
      .single();
    if (error) return dbError(error);
    employee = created;
  }

  const { data, error } = await supabase.rpc("admin_approve_registration", {
    p_registration_id: str(fd, "registration_id"),
    p_employee_id: employee.id,
  });
  revalidatePath("/", "layout");
  const result = rpcResult(data, error);
  return result?.ok ? { ok: true, message: "Aprobado." } : result;
}

export async function rejectRegistration(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_reject_registration", { p_registration_id: str(fd, "id") });
  revalidatePath("/", "layout");
  return rpcResult(data, error);
}
