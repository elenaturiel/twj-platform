-- =============================================================================
-- Pauta de suplementos por cliente: Jaime decide qué toma cada uno, cuánto y
-- cuándo (la plataforma no recomienda nada por su cuenta). Puede enlazar a una
-- de sus recomendaciones de HSN de la biblioteca.
-- =============================================================================

create table public.client_supplements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  dose text check (dose is null or length(dose) <= 80),
  timing text check (timing is null or length(timing) <= 160),
  notes text check (notes is null or length(notes) <= 500),
  affiliate_link_id uuid references public.affiliate_links (id) on delete set null,
  sort_order smallint not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_supplements_client_idx on public.client_supplements (client_id, sort_order, created_at);
create trigger client_supplements_updated_at before update on public.client_supplements
  for each row execute function public.set_updated_at();

alter table public.client_supplements enable row level security;
grant select, insert, update, delete on public.client_supplements to authenticated;

create policy client_supplements_read on public.client_supplements for select to authenticated
  using (client_id = (select public.my_client_id()) or (select public.is_staff()));
create policy client_supplements_staff_write on public.client_supplements for all to authenticated
  using ((select public.has_scope('clients'))) with check ((select public.has_scope('clients')));
