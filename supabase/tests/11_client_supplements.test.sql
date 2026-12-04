-- Pauta de suplementos: el cliente ve la suya pero no la cambia; el equipo la gestiona.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'b1@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b2', 'b2@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b3', 'staff-b@test.local', 'authenticated', 'authenticated');
update public.profiles set role = 'owner' where id = '00000000-0000-0000-0000-0000000000b3';
insert into public.clients (id, profile_id, status, plan_id, onboarding_completed_at)
select v.id::uuid, v.p::uuid, 'active', (select id from public.plans where key = 'rookie'), now()
from (values ('2b000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1'),
             ('2b000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2')) v(id, p);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}';
select lives_ok($$ insert into public.client_supplements (client_id, name, dose, timing)
  values ('2b000000-0000-0000-0000-0000000000b1', 'Creatina', '5 g', 'Cada día') $$, 'Jaime pauta un suplemento');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select name from public.client_supplements), 'Creatina', 'El cliente ve su pauta');
select throws_ok($$ insert into public.client_supplements (client_id, name)
  values ('2b000000-0000-0000-0000-0000000000b1', 'Lo que yo quiera') $$, '42501', null, 'El cliente no se la puede cambiar');
select lives_ok($$ update public.client_supplements set dose = '50 g' $$, 'Actualizar no da error…');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is((select count(*)::int from public.client_supplements), 0, 'Otro cliente no la ve');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}';
select is((select dose from public.client_supplements), '5 g', '…pero el cliente no ha cambiado la dosis');

select * from finish();
rollback;
