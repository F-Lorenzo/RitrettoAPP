"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const LINKS = [
  { href: "/panel", label: "Panel" },
  { href: "/eventos", label: "Eventos" },
  { href: "/empresas", label: "Empresas" },
  { href: "/grupos", label: "Grupos" },
  { href: "/suscripciones", label: "Suscripciones" },
  { href: "/pendientes", label: "Pendientes" },
  { href: "/configuracion", label: "Planes y tipos" },
];

export function NavLinks({ pending }: { pending: number }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0">
      {LINKS.map((l) => {
        const active = path === l.href || path.startsWith(l.href + "/");
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cx(
              "flex items-center justify-between whitespace-nowrap rounded-lg px-3 py-2 text-sm",
              active ? "bg-amber-50 font-medium text-amber-900" : "text-stone-600 hover:bg-stone-100",
            )}
          >
            {l.label}
            {l.href === "/pendientes" && pending > 0 && (
              <span className="ml-2 rounded-full bg-rose-600 px-1.5 text-xs text-white">{pending}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
