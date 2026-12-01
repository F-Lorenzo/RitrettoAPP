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
