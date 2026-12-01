import type { ReactNode } from "react";

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-amber-50 to-stone-50 px-4 py-10">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-center gap-2 text-lg font-semibold text-amber-950">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-900 text-white">☕</span>
          Ristretto Eventos
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
