import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-900 text-xl text-white">☕</div>
          <h1 className="text-2xl font-semibold">Ristretto Eventos</h1>
          <p className="text-sm text-stone-500">Panel del equipo gestor</p>
        </div>
        {error === "no-admin" && (
          <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
            Tu usuario no está habilitado como gestor. Pedí que te agreguen en la tabla <code>admins</code>.
          </p>
        )}
        <LoginForm />
      </div>
    </main>
  );
}
