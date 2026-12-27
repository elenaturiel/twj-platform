-- =============================================================================
-- Actividades del reloj (Garmin, Apple Watch, Coros, Polar, Suunto…): el cliente
-- sube el archivo .FIT / .GPX / .TCX, se lee en su móvil y aquí se guardan las
-- métricas (resumen, vueltas y una serie reducida para las gráficas).
-- No se guarda el recorrido GPS: solo números de rendimiento.
-- =============================================================================

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  workout_log_id uuid references public.workout_logs (id) on delete set null,
  source text not null check (source in ('fit', 'gpx', 'tcx')),
  file_name text check (file_name is null or length(file_name) <= 200),
  device text check (device is null or length(device) <= 120),
  sport text not null default 'other'
    check (sport in ('running', 'trail_running', 'treadmill', 'cycling', 'indoor_cycling', 'swimming', 'walking',
                     'hiking', 'strength', 'hiit', 'rowing', 'other')),
  title text check (title is null or length(title) <= 120),
  started_at timestamptz not null,
  elapsed_s integer not null check (elapsed_s between 0 and 604800),
  moving_s integer check (moving_s is null or moving_s between 0 and 604800),
  distance_m numeric(10, 1) check (distance_m is null or distance_m between 0 and 2000000),
  avg_hr smallint check (avg_hr is null or avg_hr between 20 and 260),
  max_hr smallint check (max_hr is null or max_hr between 20 and 260),
  avg_cadence smallint check (avg_cadence is null or avg_cadence between 0 and 400),
  max_cadence smallint check (max_cadence is null or max_cadence between 0 and 400),
  avg_speed_mps numeric(7, 3) check (avg_speed_mps is null or avg_speed_mps between 0 and 100),
  max_speed_mps numeric(7, 3) check (max_speed_mps is null or max_speed_mps between 0 and 100),
  ascent_m integer check (ascent_m is null or ascent_m between 0 and 100000),
  descent_m integer check (descent_m is null or descent_m between 0 and 100000),
  calories integer check (calories is null or calories between 0 and 50000),
  avg_power smallint check (avg_power is null or avg_power between 0 and 3000),
  max_power smallint check (max_power is null or max_power between 0 and 3000),
  -- Otras métricas del reloj ya formateadas: [{ "label": "Tiempo de contacto", "value": "245 ms" }]
  extra jsonb not null default '[]' check (jsonb_typeof(extra) = 'array' and pg_column_size(extra) <= 16000),
  laps jsonb not null default '[]' check (jsonb_typeof(laps) = 'array' and pg_column_size(laps) <= 200000),
  series jsonb not null default '[]' check (jsonb_typeof(series) = 'array' and pg_column_size(series) <= 300000),
  comment text check (comment is null or length(comment) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- La misma actividad subida dos veces no se duplica
  unique (client_id, started_at)
);
create index activities_client_idx on public.activities (client_id, started_at desc);
create index activities_log_idx on public.activities (workout_log_id) where workout_log_id is not null;
create trigger activities_updated_at before update on public.activities
  for each row execute function public.set_updated_at();

alter table public.activities enable row level security;
grant select, insert, update, delete on public.activities to authenticated;

-- Igual que los entrenos: el cliente las suyas (con acceso); el equipo las ve y corrige.
create policy activities_read on public.activities for select to authenticated
  using (client_id = (select public.my_client_id()) or (select public.is_staff()));
create policy activities_own_insert on public.activities for insert to authenticated
  with check (client_id = (select public.my_client_id()) and public.client_has_access(client_id));
create policy activities_update on public.activities for update to authenticated
  using (client_id = (select public.my_client_id()) or (select public.has_scope('clients')))
  with check (client_id = (select public.my_client_id()) or (select public.has_scope('clients')));
create policy activities_delete on public.activities for delete to authenticated
  using (client_id = (select public.my_client_id()) or (select public.has_scope('clients')));
