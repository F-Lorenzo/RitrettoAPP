-- =====================================================================
-- Ristretto Eventos — script completo de base de datos
-- Generado con `npm run db:bundle` a partir de supabase/migrations/.
-- Pegar entero en Supabase → SQL Editor → Run (en un proyecto vacío).
-- =====================================================================

-- ---- 20261201000000_init.sql ----
-- Ristretto Eventos — esquema inicial
-- Tablas, vistas de saldo, reglas de negocio (funciones) y RLS.

set check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- Gestores (solo ellos inician sesión)
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Empresas, grupos, empleados
-- ---------------------------------------------------------------------------
create table public.company_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  notes      text,
  created_at timestamptz not null default now()
);
create unique index company_groups_name_key on public.company_groups (lower(name));

create table public.companies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  tax_id     text,
  industry   text,
  group_id   uuid references public.company_groups (id) on delete set null,
  notes      text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index companies_name_key on public.companies (lower(name));
create index companies_group_idx on public.companies (group_id);

create table public.employees (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  full_name  text not null,
  email      text not null check (email = lower(trim(email)) and email like '%@%'),
  phone      text,
  position   text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index employees_email_key on public.employees (email);
create index employees_company_idx on public.employees (company_id);

-- ---------------------------------------------------------------------------
-- Planes, suscripciones, pagos, regalos
-- ---------------------------------------------------------------------------
create table public.plans (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  name            text not null,
  kind            text not null check (kind in ('credits', 'unlimited')),
  credits         integer check (credits is null or credits > 0),
  price           numeric(14, 2) not null default 0 check (price >= 0),
  validity_months integer not null default 12 check (validity_months > 0),
  sort_order      integer not null default 0,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  constraint plans_credits_kind check ((kind = 'credits') = (credits is not null))
);

create table public.subscriptions (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid references public.companies (id) on delete cascade,
  group_id         uuid references public.company_groups (id) on delete cascade,
  plan_id          uuid not null references public.plans (id),
  price            numeric(14, 2) not null default 0 check (price >= 0),
  start_date       date not null default current_date,
  end_date         date not null,
  status           text not null default 'active' check (status in ('active', 'upgraded', 'cancelled')),
  carried_used     integer not null default 0 check (carried_used >= 0),
  upgraded_from_id uuid references public.subscriptions (id) on delete set null,
  notes            text,
  created_at       timestamptz not null default now(),
  constraint subscriptions_one_holder check (num_nonnulls(company_id, group_id) = 1),
  constraint subscriptions_dates check (end_date >= start_date)
);
create index subscriptions_company_idx on public.subscriptions (company_id);
create index subscriptions_group_idx on public.subscriptions (group_id);

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  amount          numeric(14, 2) not null check (amount > 0),
  paid_on         date not null default current_date,
  method          text,
  notes           text,
  created_at      timestamptz not null default now()
);
create index payments_subscription_idx on public.payments (subscription_id);

-- Encuentros regalados (por ejemplo, por orden de Claudio)
create table public.credit_grants (
  id              uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  quantity        integer not null check (quantity > 0),
  reason          text not null,
  authorized_by   text not null default 'Claudio',
  created_by      uuid default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index credit_grants_subscription_idx on public.credit_grants (subscription_id);

-- ---------------------------------------------------------------------------
-- Eventos e inscripciones
-- ---------------------------------------------------------------------------
create table public.event_types (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  consumes_credit boolean not null default true,
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);
create unique index event_types_name_key on public.event_types (lower(name));

create table public.events (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  topic         text,
  description   text,
  event_type_id uuid not null references public.event_types (id),
  starts_at     timestamptz not null,
  location      text,
  capacity      integer not null check (capacity > 0),
  invite_token  text not null unique default replace(gen_random_uuid()::text, '-', ''),
  status        text not null default 'open' check (status in ('draft', 'open', 'closed', 'cancelled')),
  created_at    timestamptz not null default now()
);
create index events_starts_at_idx on public.events (starts_at);

-- employee_id null  => persona desconocida, pendiente de aprobación del gestor.
create table public.registrations (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references public.events (id) on delete cascade,
  employee_id       uuid references public.employees (id) on delete restrict,
  company_id        uuid references public.companies (id) on delete restrict,
  subscription_id   uuid references public.subscriptions (id) on delete set null,
  guest_name        text,
  guest_email       text,
  guest_company     text,
  guest_phone       text,
  status            text not null check (status in (
                      'confirmed', 'waitlisted', 'cancelled', 'late_cancelled', 'attended', 'no_show')),
  waitlist_position integer,
  cancel_token      text not null unique default replace(gen_random_uuid()::text, '-', ''),
  source            text not null default 'link' check (source in ('link', 'admin')),
  forced            boolean not null default false,
  notes             text,
  registered_at     timestamptz not null default now(),
  cancelled_at      timestamptz,
  checked_in_at     timestamptz,
  constraint registrations_person check (employee_id is not null or guest_email is not null),
  constraint registrations_company check (employee_id is null or company_id is not null)
);
create index registrations_event_idx on public.registrations (event_id);
create index registrations_company_idx on public.registrations (company_id);
create index registrations_subscription_idx on public.registrations (subscription_id);
create unique index registrations_active_employee_key
  on public.registrations (event_id, employee_id)
  where employee_id is not null and status in ('confirmed', 'waitlisted', 'attended', 'no_show');
create unique index registrations_active_guest_key
  on public.registrations (event_id, guest_email)
  where employee_id is null and status in ('confirmed', 'waitlisted', 'attended', 'no_show');

-- ---------------------------------------------------------------------------
-- Vistas
-- ---------------------------------------------------------------------------

-- Saldo de cada suscripción.
--   used     = arrastrados de un upgrade + (asistió | ausente | cancelada tarde) en eventos que cuentan
--   reserved = confirmadas en eventos que cuentan y todavía no cerrados
--   available = plan + regalos - used - reserved   (null si es ilimitada)
create view public.subscription_balances
with (security_invoker = true) as
with usage as (
  select r.subscription_id,
         count(*) filter (where r.status in ('attended', 'no_show', 'late_cancelled')) as used,
         count(*) filter (where r.status = 'confirmed' and e.status in ('open', 'draft')) as reserved
  from public.registrations r
  join public.events e on e.id = r.event_id
  join public.event_types t on t.id = e.event_type_id
  where t.consumes_credit and r.subscription_id is not null and e.status <> 'cancelled'
  group by r.subscription_id
),
grants as (
  select subscription_id, sum(quantity)::int as granted
  from public.credit_grants group by subscription_id
),
pays as (
  select subscription_id, sum(amount) as paid
  from public.payments group by subscription_id
)
select
  s.id as subscription_id,
  s.company_id,
  s.group_id,
  case when s.company_id is not null then 'company' else 'group' end as holder_type,
  coalesce(c.name, g.name) as holder_name,
  s.plan_id,
  p.code as plan_code,
  p.name as plan_name,
  p.kind as plan_kind,
  s.start_date,
  s.end_date,
  s.status,
  case when s.status = 'active' and s.end_date < current_date then 'expired' else s.status end as effective_status,
  (s.end_date - current_date) as days_left,
  p.credits as plan_credits,
  coalesce(gr.granted, 0) as granted,
  s.carried_used,
  (s.carried_used + coalesce(u.used, 0))::int as used,
  coalesce(u.reserved, 0)::int as reserved,
  case when p.kind = 'unlimited' then null else p.credits + coalesce(gr.granted, 0) end as total_credits,
  case when p.kind = 'unlimited' then null
       else (p.credits + coalesce(gr.granted, 0) - s.carried_used - coalesce(u.used, 0) - coalesce(u.reserved, 0))::int
  end as available,
  s.price,
  coalesce(pa.paid, 0) as paid,
  case when coalesce(pa.paid, 0) >= s.price then 'paid'
       when coalesce(pa.paid, 0) > 0 then 'partial'
       else 'pending' end as payment_status,
  s.upgraded_from_id,
  s.notes,
  s.created_at
from public.subscriptions s
join public.plans p on p.id = s.plan_id
left join public.companies c on c.id = s.company_id
left join public.company_groups g on g.id = s.group_id
left join usage u on u.subscription_id = s.id
left join grants gr on gr.subscription_id = s.id
left join pays pa on pa.subscription_id = s.id;

-- ---------------------------------------------------------------------------
-- Funciones de negocio
-- ---------------------------------------------------------------------------

-- Fecha local (Argentina) de un timestamp, para comparar con vigencias.
create or replace function public.local_date(ts timestamptz)
returns date
language sql
immutable
as $$ select (ts at time zone 'America/Argentina/Buenos_Aires')::date $$;

-- Suscripción que paga por una empresa en una fecha: la del grupo si existe, si no la propia.
create or replace function public.resolve_subscription(p_company_id uuid, p_on date default current_date)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.id
  from public.companies c
  join public.subscriptions s
    on (s.group_id = c.group_id or s.company_id = c.id)
  where c.id = p_company_id
    and s.status = 'active'
    and p_on between s.start_date and s.end_date
  order by (s.group_id is not null) desc, s.end_date desc, s.created_at desc
  limit 1;
$$;

-- Encuentros disponibles (null = ilimitado, -1 = sin suscripción)
create or replace function public.subscription_available(p_subscription_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case when p_subscription_id is null then -1
              else (select b.available from public.subscription_balances b
                    where b.subscription_id = p_subscription_id) end;
$$;

-- ¿Puede esta empresa reservar un lugar en este evento? (texto de error o null)
create or replace function public._booking_problem(p_event public.events, p_subscription_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_consumes boolean;
  v_available integer;
begin
  select consumes_credit into v_consumes from public.event_types where id = p_event.event_type_id;
  if not v_consumes then
    return null;
  end if;
  if p_subscription_id is null then
    return 'Tu empresa no tiene una suscripción vigente para la fecha del evento. Contactá al organizador.';
  end if;
  v_available := public.subscription_available(p_subscription_id);
  if v_available is not null and v_available <= 0 then
    return 'Tu empresa no tiene encuentros disponibles. Contactá al organizador.';
  end if;
  return null;
end;
$$;

create or replace function public._occupied(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int from public.registrations
  where event_id = p_event_id and status in ('confirmed', 'attended', 'no_show');
$$;

-- Promueve la lista de espera mientras haya cupo. Salta a quien no tenga saldo.
create or replace function public._promote_waitlist(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
  v_reg public.registrations;
  v_sub uuid;
  v_promoted integer := 0;
begin
  select * into v_event from public.events where id = p_event_id for update;
  if v_event.status not in ('open', 'draft') or v_event.starts_at <= now() then
    return 0;
  end if;

  for v_reg in
    select * from public.registrations
    where event_id = p_event_id and status = 'waitlisted'
    order by waitlist_position nulls last, registered_at
  loop
    exit when public._occupied(p_event_id) >= v_event.capacity;

    v_sub := null;
    if v_reg.employee_id is not null then
      v_sub := public.resolve_subscription(v_reg.company_id, public.local_date(v_event.starts_at));
      if public._booking_problem(v_event, v_sub) is not null then
        continue;
      end if;
    end if;

    update public.registrations
       set status = 'confirmed', waitlist_position = null, subscription_id = v_sub
     where id = v_reg.id;
    v_promoted := v_promoted + 1;
  end loop;

  return v_promoted;
end;
$$;

-- Cancela una inscripción aplicando la regla de 24 hs.
create or replace function public._cancel_registration(p_registration_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.registrations;
  v_event public.events;
  v_new_status text;
begin
  select * into v_reg from public.registrations where id = p_registration_id;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Inscripción inexistente.');
  end if;

  select * into v_event from public.events where id = v_reg.event_id for update;
  select * into v_reg from public.registrations where id = p_registration_id for update;

  if v_reg.status in ('cancelled', 'late_cancelled') then
    return jsonb_build_object('ok', true, 'status', v_reg.status, 'message', 'La inscripción ya estaba cancelada.');
  end if;
  if v_reg.status in ('attended', 'no_show') or v_event.status = 'closed' or v_event.starts_at <= now() then
    return jsonb_build_object('ok', false, 'message', 'El evento ya ocurrió; no se puede cancelar.');
  end if;

  if v_reg.status = 'waitlisted' then
    v_new_status := 'cancelled';
  elsif now() > v_event.starts_at - interval '24 hours' then
    v_new_status := 'late_cancelled';
  else
    v_new_status := 'cancelled';
  end if;

  update public.registrations
     set status = v_new_status, cancelled_at = now(), waitlist_position = null
   where id = v_reg.id;

  perform public._promote_waitlist(v_event.id);

  return jsonb_build_object(
    'ok', true,
    'status', v_new_status,
    'message', case v_new_status
                 when 'late_cancelled' then 'Inscripción cancelada con menos de 24 hs: el encuentro se descuenta igual.'
                 else 'Inscripción cancelada.' end);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC públicas (link de invitación) — únicas accesibles para anon
-- ---------------------------------------------------------------------------
create or replace function public.public_event_info(p_token text)
returns table (
  name text, topic text, description text, starts_at timestamptz, location text,
  capacity integer, occupied integer, waitlisted integer, status text,
  type_name text, consumes_credit boolean)
language sql
stable
security definer
set search_path = public
as $$
  select e.name, e.topic, e.description, e.starts_at, e.location, e.capacity,
         public._occupied(e.id),
         (select count(*)::int from public.registrations r where r.event_id = e.id and r.status = 'waitlisted'),
         e.status, t.name, t.consumes_credit
  from public.events e
  join public.event_types t on t.id = e.event_type_id
  where e.invite_token = p_token and e.status <> 'draft';
$$;

create or replace function public.public_register(
  p_token text, p_email text, p_full_name text default null,
  p_company text default null, p_phone text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_employee public.employees;
  v_existing public.registrations;
  v_sub uuid;
  v_problem text;
  v_status text;
  v_position integer;
  v_reg public.registrations;
begin
  select * into v_event from public.events where invite_token = p_token for update;
  if not found or v_event.status = 'draft' then
    return jsonb_build_object('ok', false, 'message', 'El link de invitación no es válido.');
  end if;
  if v_event.status <> 'open' or v_event.starts_at <= now() then
    return jsonb_build_object('ok', false, 'message', 'Las inscripciones para este evento están cerradas.');
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'message', 'Ingresá un email válido.');
  end if;

  select * into v_employee from public.employees where email = v_email and active;

  if found then
    select * into v_existing from public.registrations
     where event_id = v_event.id and employee_id = v_employee.id
       and status in ('confirmed', 'waitlisted', 'attended', 'no_show');
  else
    if coalesce(trim(p_full_name), '') = '' or coalesce(trim(p_company), '') = '' then
      return jsonb_build_object('ok', false, 'needs_details', true,
        'message', 'No encontramos tu email. Completá tu nombre y empresa para inscribirte.');
    end if;
    select * into v_existing from public.registrations
     where event_id = v_event.id and employee_id is null and guest_email = v_email
       and status in ('confirmed', 'waitlisted', 'attended', 'no_show');
  end if;

  if v_existing.id is not null then
    return jsonb_build_object('ok', true, 'already', true, 'status', v_existing.status,
      'cancel_token', v_existing.cancel_token, 'needs_approval', v_existing.employee_id is null,
      'message', 'Ya estabas inscripto/a en este evento.');
  end if;

  if v_employee.id is not null then
    v_sub := public.resolve_subscription(v_employee.company_id, public.local_date(v_event.starts_at));
    v_problem := public._booking_problem(v_event, v_sub);
    if v_problem is not null then
      return jsonb_build_object('ok', false, 'message', v_problem);
    end if;
  end if;

  if public._occupied(v_event.id) < v_event.capacity then
    v_status := 'confirmed';
  else
    v_status := 'waitlisted';
    select coalesce(max(waitlist_position), 0) + 1 into v_position
      from public.registrations where event_id = v_event.id and status = 'waitlisted';
  end if;

  insert into public.registrations (
    event_id, employee_id, company_id, subscription_id,
    guest_name, guest_email, guest_company, guest_phone,
    status, waitlist_position, source)
  values (
    v_event.id, v_employee.id, v_employee.company_id,
    case when v_status = 'confirmed' then v_sub end,
    case when v_employee.id is null then trim(p_full_name) end,
    case when v_employee.id is null then v_email end,
    case when v_employee.id is null then trim(p_company) end,
    case when v_employee.id is null then nullif(trim(p_phone), '') end,
    v_status, v_position, 'link')
  returning * into v_reg;

  return jsonb_build_object('ok', true, 'already', false, 'status', v_status,
    'cancel_token', v_reg.cancel_token, 'needs_approval', v_employee.id is null,
    'waitlist_position', v_position,
    'message', case when v_status = 'confirmed' then '¡Listo! Tu lugar está confirmado.'
                    else 'El evento está completo: quedaste en lista de espera (posición ' || v_position || ').' end);
end;
$$;

create or replace function public.public_registration_info(p_cancel_token text)
returns table (
  event_name text, starts_at timestamptz, location text, person_name text,
  company_name text, status text, waitlist_position integer, late_cancel_from timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select e.name, e.starts_at, e.location,
         coalesce(emp.full_name, r.guest_name),
         coalesce(c.name, r.guest_company),
         r.status, r.waitlist_position, e.starts_at - interval '24 hours'
  from public.registrations r
  join public.events e on e.id = r.event_id
  left join public.employees emp on emp.id = r.employee_id
  left join public.companies c on c.id = r.company_id
  where r.cancel_token = p_cancel_token;
$$;

create or replace function public.public_cancel(p_cancel_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.registrations where cancel_token = p_cancel_token;
  if v_id is null then
    return jsonb_build_object('ok', false, 'message', 'El link de cancelación no es válido.');
  end if;
  return public._cancel_registration(v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC de gestión (requieren ser admin)
-- ---------------------------------------------------------------------------
create or replace function public._require_admin()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo el equipo gestor puede realizar esta acción' using errcode = '42501';
  end if;
end;
$$;

-- El gestor inscribe a un empleado. p_force: ignora cupo y saldo.
create or replace function public.admin_register(p_event_id uuid, p_employee_id uuid, p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events;
  v_employee public.employees;
  v_sub uuid;
  v_problem text;
  v_status text;
  v_position integer;
begin
  perform public._require_admin();

  select * into v_event from public.events where id = p_event_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Evento inexistente.');
  end if;
  if v_event.status in ('closed', 'cancelled') then
    return jsonb_build_object('ok', false, 'message', 'El evento está cerrado o cancelado.');
  end if;

  select * into v_employee from public.employees where id = p_employee_id;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Empleado inexistente.');
  end if;

  if exists (select 1 from public.registrations
             where event_id = p_event_id and employee_id = p_employee_id
               and status in ('confirmed', 'waitlisted', 'attended', 'no_show')) then
    return jsonb_build_object('ok', false, 'message', 'Esa persona ya está inscripta.');
  end if;

  v_sub := public.resolve_subscription(v_employee.company_id, public.local_date(v_event.starts_at));
  v_problem := public._booking_problem(v_event, v_sub);
  if v_problem is not null and not p_force then
    return jsonb_build_object('ok', false, 'can_force', true, 'message', v_problem);
  end if;

  if p_force or public._occupied(p_event_id) < v_event.capacity then
    v_status := 'confirmed';
  else
    v_status := 'waitlisted';
    select coalesce(max(waitlist_position), 0) + 1 into v_position
      from public.registrations where event_id = p_event_id and status = 'waitlisted';
  end if;

  insert into public.registrations (event_id, employee_id, company_id, subscription_id,
                                    status, waitlist_position, source, forced)
  values (p_event_id, p_employee_id, v_employee.company_id,
          case when v_status = 'confirmed' then v_sub end,
          v_status, v_position, 'admin', p_force);

  return jsonb_build_object('ok', true, 'status', v_status,
    'message', case when v_status = 'confirmed' then 'Inscripción confirmada.' else 'Agregado a la lista de espera.' end);
end;
$$;

create or replace function public.admin_cancel_registration(p_registration_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._require_admin();
  return public._cancel_registration(p_registration_id);
end;
$$;

-- Check-in (p_attended=true) o deshacer check-in.
create or replace function public.admin_check_in(p_registration_id uuid, p_attended boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.registrations;
begin
  perform public._require_admin();
  select * into v_reg from public.registrations where id = p_registration_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Inscripción inexistente.');
  end if;
  if v_reg.status not in ('confirmed', 'attended', 'no_show') then
    return jsonb_build_object('ok', false, 'message', 'Solo se puede marcar asistencia de inscripciones confirmadas.');
  end if;

  if p_attended then
    update public.registrations set status = 'attended', checked_in_at = now() where id = v_reg.id;
  else
    update public.registrations
       set status = case when (select status from public.events where id = v_reg.event_id) = 'closed'
                         then 'no_show' else 'confirmed' end,
           checked_in_at = null
     where id = v_reg.id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Cierra el evento: confirmados sin check-in pasan a ausentes (se descuentan).
create or replace function public.admin_close_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_no_show integer;
begin
  perform public._require_admin();
  perform 1 from public.events where id = p_event_id for update;

  update public.registrations set status = 'no_show'
   where event_id = p_event_id and status = 'confirmed';
  get diagnostics v_no_show = row_count;

  update public.registrations set status = 'cancelled', waitlist_position = null
   where event_id = p_event_id and status = 'waitlisted';

  update public.events set status = 'closed' where id = p_event_id;
  return jsonb_build_object('ok', true, 'no_show', v_no_show);
end;
$$;

create or replace function public.admin_reopen_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._require_admin();
  update public.registrations set status = 'confirmed'
   where event_id = p_event_id and status = 'no_show';
  update public.events set status = 'open' where id = p_event_id and status = 'closed';
  return jsonb_build_object('ok', true);
end;
$$;

-- Aprueba una inscripción de un email desconocido vinculándola a un empleado.
create or replace function public.admin_approve_registration(p_registration_id uuid, p_employee_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.registrations;
  v_event public.events;
  v_employee public.employees;
begin
  perform public._require_admin();
  select * into v_reg from public.registrations where id = p_registration_id for update;
  if not found or v_reg.employee_id is not null then
    return jsonb_build_object('ok', false, 'message', 'La inscripción no está pendiente de aprobación.');
  end if;
  select * into v_employee from public.employees where id = p_employee_id;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Empleado inexistente.');
  end if;
  if exists (select 1 from public.registrations
             where event_id = v_reg.event_id and employee_id = p_employee_id and id <> v_reg.id
               and status in ('confirmed', 'waitlisted', 'attended', 'no_show')) then
    return jsonb_build_object('ok', false, 'message', 'Ese empleado ya tiene una inscripción en este evento.');
  end if;
  select * into v_event from public.events where id = v_reg.event_id;

  update public.registrations
     set employee_id = p_employee_id,
         company_id = v_employee.company_id,
         subscription_id = case when v_reg.status = 'waitlisted' or v_reg.status = 'cancelled' then null
                                else public.resolve_subscription(v_employee.company_id, public.local_date(v_event.starts_at)) end
   where id = v_reg.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Rechaza una inscripción pendiente (email desconocido): no descuenta y libera el lugar.
create or replace function public.admin_reject_registration(p_registration_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.registrations;
begin
  perform public._require_admin();
  select * into v_reg from public.registrations where id = p_registration_id for update;
  if not found or v_reg.employee_id is not null then
    return jsonb_build_object('ok', false, 'message', 'La inscripción no está pendiente de aprobación.');
  end if;
  update public.registrations
     set status = 'cancelled', cancelled_at = now(), waitlist_position = null, notes = 'Rechazada por el gestor'
   where id = v_reg.id;
  perform public._promote_waitlist(v_reg.event_id);
  return jsonb_build_object('ok', true, 'message', 'Inscripción rechazada.');
end;
$$;

-- Crea una suscripción nueva (12 meses por defecto según el plan).
create or replace function public.admin_create_subscription(
  p_plan_id uuid, p_company_id uuid default null, p_group_id uuid default null,
  p_start_date date default current_date, p_price numeric default null,
  p_amount_paid numeric default 0, p_payment_method text default null, p_notes text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.plans;
  v_id uuid;
begin
  perform public._require_admin();
  select * into v_plan from public.plans where id = p_plan_id;
  if not found then
    raise exception 'Plan inexistente';
  end if;

  insert into public.subscriptions (company_id, group_id, plan_id, price, start_date, end_date, notes)
  values (p_company_id, p_group_id, p_plan_id, coalesce(p_price, v_plan.price), p_start_date,
          (p_start_date + make_interval(months => v_plan.validity_months))::date - 1, p_notes)
  returning id into v_id;

  if coalesce(p_amount_paid, 0) > 0 then
    insert into public.payments (subscription_id, amount, method, notes)
    values (v_id, p_amount_paid, p_payment_method, 'Pago inicial');
  end if;
  return v_id;
end;
$$;

-- Upgrade: nueva suscripción con 12 meses nuevos, arrastra lo usado y cobra la diferencia.
create or replace function public.admin_upgrade_subscription(
  p_subscription_id uuid, p_new_plan_id uuid, p_price numeric default null,
  p_amount_paid numeric default 0, p_payment_method text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.subscriptions;
  v_old_balance public.subscription_balances;
  v_plan public.plans;
  v_old_plan public.plans;
  v_id uuid;
begin
  perform public._require_admin();
  select * into v_old from public.subscriptions where id = p_subscription_id for update;
  if not found or v_old.status <> 'active' then
    raise exception 'Solo se puede hacer upgrade de una suscripción activa';
  end if;
  select * into v_plan from public.plans where id = p_new_plan_id;
  select * into v_old_plan from public.plans where id = v_old.plan_id;
  if v_plan.id is null or v_plan.id = v_old_plan.id then
    raise exception 'Elegí un plan distinto al actual';
  end if;

  select * into v_old_balance from public.subscription_balances where subscription_id = v_old.id;

  insert into public.subscriptions (company_id, group_id, plan_id, price, start_date, end_date,
                                    carried_used, upgraded_from_id, notes)
  values (v_old.company_id, v_old.group_id, v_plan.id,
          coalesce(p_price, greatest(v_plan.price - v_old_plan.price, 0)),
          current_date,
          (current_date + make_interval(months => v_plan.validity_months))::date - 1,
          greatest(v_old_balance.used - v_old_balance.granted, 0),
          v_old.id,
          'Upgrade desde ' || v_old_plan.name)
  returning id into v_id;

  update public.subscriptions set status = 'upgraded' where id = v_old.id;

  -- Las reservas futuras pasan a descontarse de la nueva suscripción.
  update public.registrations r set subscription_id = v_id
    from public.events e
   where e.id = r.event_id and r.subscription_id = v_old.id
     and r.status = 'confirmed' and e.status in ('open', 'draft');

  if coalesce(p_amount_paid, 0) > 0 then
    insert into public.payments (subscription_id, amount, method, notes)
    values (v_id, p_amount_paid, p_payment_method, 'Pago de diferencia por upgrade');
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Vista de empresas con su suscripción vigente y asistencias
-- ---------------------------------------------------------------------------
create view public.company_overview
with (security_invoker = true) as
select
  c.id,
  c.name,
  c.tax_id,
  c.industry,
  c.active,
  c.group_id,
  g.name as group_name,
  (select count(*)::int from public.employees e where e.company_id = c.id and e.active) as employees_count,
  public.resolve_subscription(c.id, current_date) as current_subscription_id,
  (select count(*)::int from public.registrations r where r.company_id = c.id and r.status = 'attended') as attended_count,
  (select count(*)::int from public.registrations r
     join public.events ev on ev.id = r.event_id
     join public.event_types t on t.id = ev.event_type_id
    where r.company_id = c.id and t.consumes_credit
      and r.status in ('attended', 'no_show', 'late_cancelled')) as charged_count,
  (select max(ev.starts_at) from public.registrations r
     join public.events ev on ev.id = r.event_id
    where r.company_id = c.id and r.status = 'attended') as last_attended_at,
  c.created_at
from public.companies c
left join public.company_groups g on g.id = c.group_id;

-- ---------------------------------------------------------------------------
-- RLS y permisos
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['admins', 'company_groups', 'companies', 'employees', 'plans', 'subscriptions',
                           'payments', 'credit_grants', 'event_types', 'events', 'registrations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy "gestores: acceso total" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
      t);
  end loop;
end $$;

revoke all on public.subscription_balances, public.company_overview from anon;

-- Funciones: nada para anon salvo las públicas.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.public_event_info(text) to anon;
grant execute on function public.public_register(text, text, text, text, text) to anon;
grant execute on function public.public_registration_info(text) to anon;
grant execute on function public.public_cancel(text) to anon;
-- Internas: ni siquiera authenticated las llama directo.
revoke execute on function public._promote_waitlist(uuid) from authenticated;
revoke execute on function public._cancel_registration(uuid) from authenticated;

alter default privileges in schema public revoke execute on functions from public, anon;

-- ---- 20261201000100_base_data.sql ----
-- Datos base: planes y tipos de evento (editables desde la app).
insert into public.plans (code, name, kind, credits, price, validity_months, sort_order) values
  ('ORO',     'Oro',     'credits',    2,    0, 12, 1),
  ('PLATINO', 'Platino', 'credits',    4,    0, 12, 2),
  ('RB1',     'RB1',     'credits',    12,   0, 12, 3),
  ('RB2',     'RB2',     'credits',    20,   0, 12, 4),
  ('MED',     'MED (anual ilimitado)', 'unlimited', null, 0, 12, 5)
on conflict (code) do nothing;

insert into public.event_types (name, consumes_credit) values
  ('Almuerzo', true),
  ('Encuentro presencial', true),
  ('Virtual', false),
  ('Whisketters (pago)', false)
on conflict do nothing;

-- =====================================================================
-- ÚLTIMO PASO: habilitar al primer gestor.
-- 1) Supabase → Authentication → Users → "Add user" (email + contraseña).
-- 2) Correr esto con ese email:
--
--   insert into public.admins (user_id, full_name)
--   select id, 'Tu nombre' from auth.users where email = 'tu-email@ejemplo.com';
-- =====================================================================
