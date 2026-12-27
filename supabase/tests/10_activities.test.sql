-- Actividades del reloj: cada cliente sube y ve las suyas; el equipo las ve todas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'a1@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'a2@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'staff-a@test.local', 'authenticated', 'authenticated');
update public.profiles set role = 'owner' where id = '00000000-0000-0000-0000-0000000000a3';
insert into public.clients (id, profile_id, status, plan_id, onboarding_completed_at)
select v.id::uuid, v.p::uuid, 'active', (select id from public.plans where key = 'rookie'), now()
from (values ('2a000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
             ('2a000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2')) v(id, p);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$ insert into public.activities (client_id, source, sport, started_at, elapsed_s, distance_m, avg_hr)
  values ('2a000000-0000-0000-0000-0000000000a1', 'fit', 'running', '2026-12-01 08:00+01', 3000, 10000, 150) $$,
  'El cliente sube su actividad');
select throws_ok($$ insert into public.activities (client_id, source, started_at, elapsed_s)
  values ('2a000000-0000-0000-0000-0000000000a2', 'fit', '2026-12-01 09:00+01', 60) $$,
  '42501', null, 'No puede subir actividades a nombre de otro');
select throws_ok($$ insert into public.activities (client_id, source, started_at, elapsed_s)
  values ('2a000000-0000-0000-0000-0000000000a1', 'fit', '2026-12-01 08:00+01', 60) $$,
  '23505', null, 'La misma actividad no se duplica');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is((select count(*)::int from public.activities), 0, 'Otro cliente no la ve');
select lives_ok($$ delete from public.activities $$, 'Borrar no da error…');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select is((select distance_m from public.activities where client_id = '2a000000-0000-0000-0000-0000000000a1'), 10000.0,
  '…pero no borra nada: Jaime sigue viendo la actividad con sus métricas');

select * from finish();
rollback;
