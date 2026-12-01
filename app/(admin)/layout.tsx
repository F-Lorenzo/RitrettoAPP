import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { logout } from "@/app/login/actions";
import { NavLinks } from "./nav-links";

export default async function AdminLayout({ children }: LayoutProps<"/">) {
  const { admin, user, supabase } = await requireAdmin();
  const { count: pending } = await supabase
    .from("registrations")
    .select("id", { count: "exact", head: true })
    .is("employee_id", null)
    .in("status", ["confirmed", "waitlisted"]);

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-stone-200 bg-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-4 md:block">
          <Link href="/panel" className="flex items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-900 text-white">☕</span>
            Ristretto Eventos
          </Link>
          <form action={logout} className="md:hidden">
            <button className="text-xs text-amber-900 hover:underline">Salir</button>
          </form>
        </div>
        <NavLinks pending={pending ?? 0} />
        <div className="hidden border-t border-stone-100 px-4 py-3 text-xs text-stone-500 md:absolute md:bottom-0 md:block md:w-full">
          <div className="truncate">{admin.full_name || user.email}</div>
          <form action={logout}>
            <button className="mt-1 text-amber-900 hover:underline">Cerrar sesión</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}
