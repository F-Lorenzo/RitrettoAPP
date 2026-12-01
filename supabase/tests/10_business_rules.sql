-- Escenarios de reglas de negocio. Correr sobre una base con el stub + migraciones:
--   psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/10_business_rules.sql
-- Cada bloque usa ASSERT: si algo falla, psql corta con error.

begin;

-- Gestor y usuario no gestor
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'gestor@ristretto.test'),
  ('00000000-0000-0000-0000-00000000000b', 'intruso@ristretto.test');
insert into public.admins (user_id, full_name) values ('00000000-0000-0000-0000-00000000000a', 'Gestor');

-- Actuar como gestor
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);

-- Empresas / grupo / empleados
insert into public.company_groups (name) values ('Grupo Pérez');
insert into public.companies (name, group_id) values
  ('Alfa', null),
  ('Beta', (select id from public.company_groups where name = 'Grupo Pérez')),
  ('Gamma', (select id from public.company_groups where name = 'Grupo Pérez')),
  ('Delta', null),
  ('Épsilon', null),
  ('Zeta', null);
insert into public.employees (company_id, full_name, email)
select c.id, x.n, x.e from (values
  ('Alfa', 'Ana Alfa', 'a1@alfa.com'), ('Alfa', 'Andrés Alfa', 'a2@alfa.com'), ('Alfa', 'Abril Alfa', 'a3@alfa.com'),
  ('Beta', 'Bruno Beta', 'b1@beta.com'), ('Gamma', 'Gina Gamma', 'c1@gamma.com'),
  ('Delta', 'Diego Delta', 'd1@delta.com'), ('Épsilon', 'Eva Épsilon', 'e1@eps.com'),
  ('Zeta', 'Zoe Zeta', 'z1@zeta.com')) as x(c, n, e)
join public.companies c on c.name = x.c;

-- Suscripciones: Alfa Platino (4), Grupo RB1 (12), Delta MED, Zeta Platino; Épsilon sin suscripción.
select public.admin_create_subscription((select id from public.plans where code = 'PLATINO'),
  p_company_id => (select id from public.companies where name = 'Alfa'), p_price => 400);
select public.admin_create_subscription((select id from public.plans where code = 'RB1'),
  p_group_id => (select id from public.company_groups where name = 'Grupo Pérez'), p_price => 1000, p_amount_paid => 500);
select public.admin_create_subscription((select id from public.plans where code = 'MED'),
  p_company_id => (select id from public.companies where name = 'Delta'), p_price => 0);
select public.admin_create_subscription((select id from public.plans where code = 'PLATINO'),
  p_company_id => (select id from public.companies where name = 'Zeta'), p_price => 400, p_amount_paid => 400);

-- Eventos
insert into public.events (name, topic, event_type_id, starts_at, capacity, invite_token) values
  ('Almuerzo 1', 'IA', (select id from public.event_types where name = 'Almuerzo'), now() + interval '3 days', 2, 'tok1'),
  ('Almuerzo 2', 'Ventas', (select id from public.event_types where name = 'Almuerzo'), now() + interval '2 hours', 5, 'tok2'),
  ('Almuerzo 3', 'Finanzas', (select id from public.event_types where name = 'Almuerzo'), now() + interval '5 days', 10, 'tok3'),
  ('Almuerzo 4', 'RRHH', (select id from public.event_types where name = 'Almuerzo'), now() + interval '6 days', 10, 'tok4'),
  ('Charla virtual', 'Marketing', (select id from public.event_types where name = 'Virtual'), now() + interval '4 days', 50, 'tokv'),
  ('Borrador', null, (select id from public.event_types where name = 'Almuerzo'), now() + interval '9 days', 10, 'tokd');
update public.events set status = 'draft' where invite_token = 'tokd';

-- Helpers de test
create function pg_temp.reg_status(p_token text, p_email text) returns text language sql as $$
  select r.status from public.registrations r
  join public.events e on e.id = r.event_id
  left join public.employees emp on emp.id = r.employee_id
  where e.invite_token = p_token and coalesce(emp.email, r.guest_email) = p_email
  order by r.registered_at desc limit 1 $$;
create function pg_temp.bal(p_company text) returns public.subscription_balances language sql as $$
  select b.* from public.subscription_balances b
  where b.subscription_id = public.resolve_subscription((select id from public.companies where name = p_company)) $$;

-- Las RPC públicas corren como anon
reset role;
set local role anon;

do $$
declare r jsonb;
begin
  -- 1) Cupo 2: dos confirmados, el tercero a lista de espera
  r := public.public_register('tok1', 'A1@alfa.com ');
  assert r->>'status' = 'confirmed', r::text;
  r := public.public_register('tok1', 'a2@alfa.com');
  assert r->>'status' = 'confirmed', r::text;
  r := public.public_register('tok1', 'b1@beta.com');
  assert r->>'status' = 'waitlisted' and (r->>'waitlist_position')::int = 1, r::text;
  -- Reintento idempotente
  r := public.public_register('tok1', 'a1@alfa.com');
  assert (r->>'already')::boolean, r::text;
  -- Borrador no es público
  r := public.public_register('tokd', 'a1@alfa.com');
  assert not (r->>'ok')::boolean, r::text;
  -- Anon no ve tablas
  begin
    perform 1 from public.companies;
    assert false, 'anon no debería leer companies';
  exception when insufficient_privilege then null;
  end;
  -- Info pública
  assert (select occupied from public.public_event_info('tok1')) = 2;
  assert (select waitlisted from public.public_event_info('tok1')) = 1;
end $$;

-- 2) Cancelación con más de 24 hs: libre y promueve la lista de espera
-- (el token lo lee el gestor; la cancelación misma la puede hacer cualquiera con el token)
reset role;
set local role authenticated;
do $$
declare r jsonb;
begin
  r := public.public_cancel((select cancel_token from public.registrations r
                              join public.employees e on e.id = r.employee_id
                              join public.events ev on ev.id = r.event_id
                             where e.email = 'a1@alfa.com' and ev.invite_token = 'tok1'));
  assert r->>'status' = 'cancelled', r::text;
end $$;

do $$
begin
  assert pg_temp.reg_status('tok1', 'a1@alfa.com') = 'cancelled';
  assert pg_temp.reg_status('tok1', 'b1@beta.com') = 'confirmed', 'b1 debió ser promovido';
  -- b1 (Beta, en grupo) reserva sobre la suscripción del grupo
  assert (select subscription_id from public.registrations r join public.employees e on e.id = r.employee_id
           where e.email = 'b1@beta.com')
       = (select id from public.subscriptions where group_id is not null);
  -- Alfa: 1 reserva (a2)
  assert (pg_temp.bal('Alfa')).reserved = 1 and (pg_temp.bal('Alfa')).available = 3, (pg_temp.bal('Alfa'))::text;
end $$;

-- 3) Cancelación con menos de 24 hs: se descuenta y se libera el cupo
reset role;
set local role anon;
do $$
declare r jsonb;
begin
  r := public.public_register('tok2', 'a1@alfa.com');
  assert r->>'status' = 'confirmed', r::text;
  r := public.public_cancel(r->>'cancel_token');
  assert r->>'status' = 'late_cancelled', r::text;
end $$;
reset role;
set local role authenticated;
do $$
begin
  assert (pg_temp.bal('Alfa')).used = 1, 'la cancelación tardía debe descontar';
  assert public._occupied((select id from public.events where invite_token = 'tok2')) = 0, 'el cupo debe liberarse';
end $$;

-- 4) Check-in + cierre; ausentes se descuentan; 2 empleados de la misma empresa = 2 encuentros
do $$
declare r jsonb; v_e3 uuid := (select id from public.events where invite_token = 'tok3');
begin
  r := public.admin_register(v_e3, (select id from public.employees where email = 'a2@alfa.com'));
  assert r->>'status' = 'confirmed', r::text;
  r := public.admin_register(v_e3, (select id from public.employees where email = 'a3@alfa.com'));
  assert r->>'status' = 'confirmed', r::text;
  -- Alfa: used 1 + reservas (a2 en tok1, a2 y a3 en tok3) = 3 → disponible 0
  assert (pg_temp.bal('Alfa')).available = 0, (pg_temp.bal('Alfa'))::text;

  perform public.admin_check_in(id) from public.registrations where event_id = v_e3;
  perform public.admin_close_event(v_e3);
  -- tok1: a2 no hizo check-in → ausente al cerrar
  perform public.admin_close_event((select id from public.events where invite_token = 'tok1'));
  assert pg_temp.reg_status('tok1', 'a2@alfa.com') = 'no_show';
  assert pg_temp.reg_status('tok3', 'a3@alfa.com') = 'attended';
  assert (pg_temp.bal('Alfa')).used = 4 and (pg_temp.bal('Alfa')).available = 0, (pg_temp.bal('Alfa'))::text;
  assert (select attended_count from public.company_overview where name = 'Alfa') = 2;
  assert (select charged_count from public.company_overview where name = 'Alfa') = 4;
end $$;

-- 5) Sin saldo: el link rechaza; el gestor puede forzar
reset role;
set local role anon;
do $$
declare r jsonb;
begin
  r := public.public_register('tok4', 'a1@alfa.com');
  assert not (r->>'ok')::boolean and r->>'message' like '%no tiene encuentros disponibles%', r::text;
  -- Sin suscripción: rechazado en evento que cuenta
  r := public.public_register('tok4', 'e1@eps.com');
  assert not (r->>'ok')::boolean and r->>'message' like '%suscripción vigente%', r::text;
  -- Pero un evento virtual no cuenta: entra igual
  r := public.public_register('tokv', 'e1@eps.com');
  assert r->>'status' = 'confirmed', r::text;
  -- MED nunca bloquea
  r := public.public_register('tok4', 'd1@delta.com');
  assert r->>'status' = 'confirmed', r::text;
end $$;
reset role;
set local role authenticated;
do $$
declare r jsonb; v_e4 uuid := (select id from public.events where invite_token = 'tok4');
begin
  r := public.admin_register(v_e4, (select id from public.employees where email = 'a1@alfa.com'));
  assert not (r->>'ok')::boolean and (r->>'can_force')::boolean, r::text;
  r := public.admin_register(v_e4, (select id from public.employees where email = 'a1@alfa.com'), true);
  assert r->>'status' = 'confirmed', r::text;
  assert (pg_temp.bal('Alfa')).available = -1;
  assert (pg_temp.bal('Delta')).available is null and (pg_temp.bal('Delta')).total_credits is null;
end $$;

-- 6) Virtual no descuenta
do $$
begin
  perform public.admin_check_in(r.id) from public.registrations r
    join public.events e on e.id = r.event_id where e.invite_token = 'tokv';
  perform public.admin_close_event((select id from public.events where invite_token = 'tokv'));
  assert (select charged_count from public.company_overview where name = 'Épsilon') = 0;
  assert (select attended_count from public.company_overview where name = 'Épsilon') = 1;
end $$;

-- 7) Regalo de Claudio
do $$
begin
  insert into public.credit_grants (subscription_id, quantity, reason)
  values ((pg_temp.bal('Alfa')).subscription_id, 2, 'Cortesía por referir 3 empresas');
  assert (pg_temp.bal('Alfa')).granted = 2 and (pg_temp.bal('Alfa')).total_credits = 6;
  assert (pg_temp.bal('Alfa')).available = 1, (pg_temp.bal('Alfa'))::text;
  assert (select authorized_by from public.credit_grants limit 1) = 'Claudio';
end $$;

-- 8) Upgrade (ejemplo del cliente): Platino con 4 usados → RB1 = 12 - 4 = 8, 12 meses nuevos, paga la diferencia
do $$
declare v_old uuid := (pg_temp.bal('Zeta')).subscription_id; v_new uuid; b public.subscription_balances;
begin
  update public.plans set price = 400 where code = 'PLATINO';
  update public.plans set price = 1000 where code = 'RB1';
  insert into public.registrations (event_id, employee_id, company_id, subscription_id, status)
  select e.id, emp.id, emp.company_id, v_old, 'attended'
  from public.events e, public.employees emp
  where emp.email = 'z1@zeta.com' and e.invite_token in ('tok1', 'tok2', 'tok3', 'tokd');
  assert (pg_temp.bal('Zeta')).available = 0;

  v_new := public.admin_upgrade_subscription(v_old, (select id from public.plans where code = 'RB1'), p_amount_paid => 600);
  select * into b from public.subscription_balances where subscription_id = v_new;
  assert b.available = 8, b::text;
  assert b.price = 600 and b.payment_status = 'paid', b::text;
  assert b.end_date = (current_date + interval '12 months')::date - 1, b::text;
  assert (select status from public.subscriptions where id = v_old) = 'upgraded';
  assert public.resolve_subscription((select id from public.companies where name = 'Zeta')) = v_new;
end $$;

-- 9) Upgrade de Alfa (con regalo y una reserva futura): la reserva pasa a la nueva
do $$
declare v_old uuid := (pg_temp.bal('Alfa')).subscription_id; v_new uuid; b public.subscription_balances;
begin
  v_new := public.admin_upgrade_subscription(v_old, (select id from public.plans where code = 'RB1'));
  select * into b from public.subscription_balances where subscription_id = v_new;
  -- usados 4 - regalo 2 = 2 arrastrados; 12 - 2 - 1 reserva = 9
  assert b.carried_used = 2 and b.reserved = 1 and b.available = 9, b::text;
  assert b.price = 600 and b.payment_status = 'pending', b::text;
end $$;

-- 10) Email desconocido → pendiente de aprobación (ocupa lugar), luego se aprueba
reset role;
set local role anon;
do $$
declare r jsonb;
begin
  r := public.public_register('tok4', 'nuevo@omega.com');
  assert (r->>'needs_details')::boolean, r::text;
  r := public.public_register('tok4', 'nuevo@omega.com', 'Nora Nueva', 'Omega SA', '1155550000');
  assert r->>'status' = 'confirmed' and (r->>'needs_approval')::boolean, r::text;
end $$;
reset role;
set local role authenticated;
do $$
declare r jsonb; v_reg uuid; v_emp uuid;
begin
  select id into v_reg from public.registrations where guest_email = 'nuevo@omega.com';
  insert into public.companies (name) values ('Omega SA');
  insert into public.employees (company_id, full_name, email)
  values ((select id from public.companies where name = 'Omega SA'), 'Nora Nueva', 'nuevo@omega.com')
  returning id into v_emp;
  r := public.admin_approve_registration(v_reg, v_emp);
  assert (r->>'ok')::boolean, r::text;
  assert (select employee_id from public.registrations where id = v_reg) = v_emp;
  -- Omega no tiene suscripción: queda sin saldo asignado (el gestor lo ve)
  assert (select subscription_id from public.registrations where id = v_reg) is null;
end $$;

-- 10b) Rechazar un pendiente libera el lugar y promueve la espera
do $$
declare r jsonb; v_e uuid;
begin
  insert into public.events (name, event_type_id, starts_at, capacity, invite_token)
  values ('Almuerzo chico', (select id from public.event_types where name = 'Almuerzo'), now() + interval '8 days', 1, 'tok5')
  returning id into v_e;
  set local role anon;
  r := public.public_register('tok5', 'desconocido@x.com', 'Des Conocido', 'X SRL');
  assert r->>'status' = 'confirmed', r::text;
  r := public.public_register('tok5', 'd1@delta.com');
  assert r->>'status' = 'waitlisted', r::text;
  reset role;
  set local role authenticated;
  r := public.admin_reject_registration((select id from public.registrations where guest_email = 'desconocido@x.com'));
  assert (r->>'ok')::boolean, r::text;
  assert pg_temp.reg_status('tok5', 'desconocido@x.com') = 'cancelled';
  assert pg_temp.reg_status('tok5', 'd1@delta.com') = 'confirmed';
end $$;

-- 11) Un usuario logueado que no es gestor no puede hacer nada
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$
begin
  assert (select count(*) from public.companies) = 0, 'no gestor no debe ver empresas';
  begin
    perform public.admin_close_event((select id from public.events limit 1));
    assert false, 'no gestor no debería cerrar eventos';
  exception when insufficient_privilege then null;
  end;
end $$;

select 'OK: todos los escenarios pasaron' as resultado;
rollback;
