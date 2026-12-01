import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Devuelve el cliente de Supabase y el gestor logueado, o redirige al login. */
export const requireAdmin = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: admin } = await supabase
    .from("admins")
    .select("user_id, full_name")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!admin) redirect("/login?error=no-admin");

  return { supabase, user, admin };
});
