# Ristretto Eventos

App interna para gestionar la red de eventos de networking **Ristretto**: empresas, empleados, grupos de empresas, suscripciones, pagos, regalos, eventos con link de inscripción, lista de espera, asistencia y un panel de alertas.

**Stack:** Next.js 16 (App Router, Server Actions) · Supabase (Postgres + Auth + RLS) · Tailwind CSS 4 · TypeScript · Vitest.

## Puesta en marcha

### 1. Base de datos (Supabase)

1. Creá un proyecto en [supabase.com](https://supabase.com).
2. Abrí **SQL Editor**, pegá el contenido completo de [`supabase/setup.sql`](supabase/setup.sql) y ejecutalo.
   Crea tablas, vistas, reglas de negocio, seguridad (RLS) y los planes/tipos de evento iniciales.
3. Creá tu usuario en **Authentication → Users → Add user** (email + contraseña).
4. Habilitalo como gestor (cambiá el email):

   ```sql
   insert into public.admins (user_id, full_name)
   select id, 'Tu nombre' from auth.users where email = 'tu-email@ejemplo.com';
   ```

   Repetí 3 y 4 para cada persona del equipo (por ejemplo Claudio).

### 2. App

```bash
cp .env.example .env.local   # completar con Project Settings → API de Supabase
npm install
npm run dev                  # http://localhost:3000
```

Variables:

| Variable | Dónde está |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → anon / publishable key |
| `NEXT_PUBLIC_SITE_URL` (opcional) | URL pública de la app, para los links de invitación |

No hace falta la `service_role` key: todo pasa por RLS y funciones de la base.

Para publicarla, Vercel funciona directo: importá el repo y cargá las mismas variables.

## Cómo funciona

| Tema | Regla |
|---|---|
| Empresas | Toda persona pertenece a una empresa, aunque sea unipersonal. |
| Grupos | Empresas del mismo dueño. Si el grupo tiene suscripción vigente, todas sus empresas descuentan de esa bolsa; si no, cada una de la suya. |
| Planes | Oro 2 · Platino 4 · RB1 12 · RB2 20 encuentros, 12 meses desde la compra. MED: ilimitado anual. Se editan en *Planes y tipos*. |
| Qué descuenta | Cada persona que va = 1 encuentro (2 empleados de la misma empresa = 2). Solo los tipos de evento marcados “Descuenta”: los virtuales y los pagos (Whisketters) no. |
| Inscripción | Reserva el lugar, todavía no descuenta. Sin cupo → lista de espera. |
| Cancelación | Hasta 24 hs antes: gratis. Con menos de 24 hs: se descuenta igual y el lugar pasa al primero de la lista de espera. |
| Asistencia | Check-in en la ficha del evento. Al **cerrar el evento**, quien no tiene check-in queda *ausente* y se descuenta. |
| Sin saldo | El link público no deja anotarse. El gestor puede inscribir igual con “Forzar”. MED nunca se bloquea. |
| Upgrade | Paga la diferencia (precio nuevo − anterior), arranca 12 meses nuevos y arrastra lo usado. Ej.: Platino con 4 usados → RB1 = 12 − 4 = 8 disponibles. |
| Regalos | Encuentros extra sobre una suscripción, con motivo y “autorizado por” (por defecto Claudio). Quedan en el historial. |
| Pagos | Se registran a mano. Estado: pagado / parcial / impago. |
| Link público | Email ya cargado → se vincula a su empresa. Email desconocido → completa nombre y empresa, reserva su lugar y queda en **Pendientes** para que el gestor lo asigne. Al anotarse recibe un link para cancelar (no hay emails automáticos en esta versión). |

## Estructura

```
app/(admin)/        panel, eventos, empresas, grupos, suscripciones, pendientes, configuración
app/e/[token]       inscripción pública
app/cancelar/[token] cancelación pública
app/login           ingreso de gestores
lib/domain/         reglas puras (24 hs, alertas, upgrade) + tests
supabase/migrations/ esquema versionado; supabase/setup.sql es el bundle para pegar
supabase/tests/     escenarios SQL de reglas de negocio
proxy.ts            refresca la sesión y protege las rutas de gestión
```

## Desarrollo

```bash
npm test             # tests de lib/domain (Vitest)
npm run lint
npm run build
npm run db:bundle    # regenera supabase/setup.sql después de agregar una migración
```

Probar las reglas SQL en un Postgres local (sin Supabase):

```bash
createdb ristretto_test
psql -v ON_ERROR_STOP=1 -d ristretto_test \
  -f supabase/tests/00_supabase_stub.sql \
  -f supabase/setup.sql \
  -f supabase/tests/10_business_rules.sql
```

Cambios futuros de base: agregá un archivo nuevo en `supabase/migrations/` (no edites los existentes una vez aplicados), corré `npm run db:bundle` y ejecutá en Supabase solo el archivo nuevo.
