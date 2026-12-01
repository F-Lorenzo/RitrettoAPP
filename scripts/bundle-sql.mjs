// Junta las migraciones en un único script para pegar en el SQL Editor de Supabase.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "supabase/migrations";
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const header = `-- =====================================================================
-- Ristretto Eventos — script completo de base de datos
-- Generado con \`npm run db:bundle\` a partir de supabase/migrations/.
-- Pegar entero en Supabase → SQL Editor → Run (en un proyecto vacío).
-- =====================================================================

`;
const footer = `
-- =====================================================================
-- ÚLTIMO PASO: habilitar al primer gestor.
-- 1) Supabase → Authentication → Users → "Add user" (email + contraseña).
-- 2) Correr esto con ese email:
--
--   insert into public.admins (user_id, full_name)
--   select id, 'Tu nombre' from auth.users where email = 'tu-email@ejemplo.com';
-- =====================================================================
`;
const body = files.map((f) => `-- ---- ${f} ----\n${readFileSync(join(dir, f), "utf8")}`).join("\n");
writeFileSync("supabase/setup.sql", header + body + footer);
console.log(`supabase/setup.sql generado (${files.length} migraciones)`);
