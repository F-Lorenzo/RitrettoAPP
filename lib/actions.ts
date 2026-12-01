import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import type { ActionResult } from "./types";

export function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}
export function optStr(fd: FormData, key: string): string | null {
  const v = str(fd, key);
  return v === "" ? null : v;
}
export function num(fd: FormData, key: string): number | null {
  const v = str(fd, key).replace(",", ".");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function dbError(error: PostgrestError | null): ActionResult {
  if (!error) return { ok: true };
  if (error.code === "23505") return { ok: false, message: "Ya existe un registro con ese nombre o email." };
  if (error.code === "23503") return { ok: false, message: "No se puede borrar: tiene datos relacionados." };
  if (error.code === "42501") return { ok: false, message: "No tenés permiso para esta acción." };
  return { ok: false, message: error.message };
}

/** Respuesta jsonb {ok, message} de una RPC */
export function rpcResult(data: unknown, error: PostgrestError | null): ActionResult {
  if (error) return dbError(error);
  const r = data as { ok?: boolean; message?: string; can_force?: boolean } | null;
  return { ok: Boolean(r?.ok), message: r?.message, canForce: r?.can_force };
}
