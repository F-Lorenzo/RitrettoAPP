"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { dbError, num, optStr, str } from "@/lib/actions";
import type { ActionResult } from "@/lib/types";

function done(result: ActionResult, okMessage: string): ActionResult {
  if (result?.ok) {
    revalidatePath("/", "layout");
    return { ok: true, message: okMessage };
  }
  return result;
}

export async function createSubscription(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const holderType = str(fd, "holder_type");
  const holderId = str(fd, "holder_id");
  const { error } = await supabase.rpc("admin_create_subscription", {
    p_plan_id: str(fd, "plan_id"),
    p_company_id: holderType === "company" ? holderId : null,
    p_group_id: holderType === "group" ? holderId : null,
    p_start_date: str(fd, "start_date") || new Date().toISOString().slice(0, 10),
    p_price: num(fd, "price"),
    p_amount_paid: num(fd, "amount_paid") ?? 0,
    p_payment_method: optStr(fd, "method"),
    p_notes: optStr(fd, "notes"),
  });
  return done(dbError(error), "Suscripción creada.");
}

export async function addPayment(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const amount = num(fd, "amount");
  if (!amount || amount <= 0) return { ok: false, message: "Ingresá un monto mayor a 0." };
  const { error } = await supabase.from("payments").insert({
    subscription_id: str(fd, "subscription_id"),
    amount,
    paid_on: str(fd, "paid_on") || undefined,
    method: optStr(fd, "method"),
    notes: optStr(fd, "notes"),
  });
  return done(dbError(error), "Pago registrado.");
}

export async function deletePayment(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("payments").delete().eq("id", str(fd, "id"));
  return done(dbError(error), "Pago eliminado.");
}

export async function addGrant(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireAdmin();
  const quantity = num(fd, "quantity");
  if (!quantity || quantity <= 0 || !Number.isInteger(quantity)) return { ok: false, message: "La cantidad debe ser un número entero mayor a 0." };
  const reason = str(fd, "reason");
  if (!reason) return { ok: false, message: "Indicá el motivo del regalo." };
  const { error } = await supabase.from("credit_grants").insert({
    subscription_id: str(fd, "subscription_id"),
    quantity,
    reason,
    authorized_by: str(fd, "authorized_by") || "Claudio",
    created_by: user.id,
  });
  return done(dbError(error), `Se regalaron ${quantity} encuentro(s).`);
}

export async function deleteGrant(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("credit_grants").delete().eq("id", str(fd, "id"));
  return done(dbError(error), "Regalo eliminado.");
}

export async function upgradeSubscription(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("admin_upgrade_subscription", {
    p_subscription_id: str(fd, "subscription_id"),
    p_new_plan_id: str(fd, "plan_id"),
    p_price: num(fd, "price"),
    p_amount_paid: num(fd, "amount_paid") ?? 0,
    p_payment_method: optStr(fd, "method"),
  });
  return done(dbError(error), "Upgrade realizado.");
}

export async function cancelSubscription(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("subscriptions").update({ status: "cancelled" }).eq("id", str(fd, "id"));
  return done(dbError(error), "Suscripción dada de baja.");
}
