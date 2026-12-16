-- Atea installer-first data contract.
-- Review with the project owner, then apply through a Supabase migration.

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null default 'homeowner' check (role in ('installer', 'admin', 'homeowner')),
  tenant_id uuid references public.tenants(id) on delete set null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.controllers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete set null,
  serial text not null unique,
  firmware_version text,
  status text not null default 'unclaimed' check (status in ('unclaimed', 'installed', 'suspended', 'retired')),
  last_seen timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.controller_memberships (
  controller_id uuid not null references public.controllers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  access_role text not null check (access_role in ('installer', 'homeowner')),
  created_at timestamptz not null default now(),
  primary key (controller_id, user_id)
);

create table if not exists public.installations (
  controller_id uuid primary key references public.controllers(id) on delete cascade,
  installer_id uuid not null references public.profiles(id),
  homeowner_id uuid references public.profiles(id),
  status text not null default 'in_progress' check (status in ('in_progress', 'signed_off', 'reopened')),
  configuration jsonb not null default '{}'::jsonb,
  signed_off_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.scenes (
  id uuid primary key default gen_random_uuid(),
  controller_id uuid not null references public.controllers(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  scene_key text not null,
  name text not null,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (controller_id, owner_id, scene_key)
);

create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  controller_id uuid not null references public.controllers(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  scene_id uuid references public.scenes(id) on delete set null,
  local_time time not null,
  timezone text not null default 'Pacific/Auckland',
  days_mask smallint not null check (days_mask between 0 and 127),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  last_executed_at timestamptz
);

alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.controllers enable row level security;
alter table public.controller_memberships enable row level security;
alter table public.installations enable row level security;
alter table public.scenes enable row level security;
alter table public.schedules enable row level security;

create policy "users can read their profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create policy "users can create their homeowner profile" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id and role = 'homeowner' and approved = false and tenant_id is null);

create policy "members can read assigned controllers" on public.controllers
  for select to authenticated using (exists (
    select 1 from public.controller_memberships m
    where m.controller_id = controllers.id and m.user_id = (select auth.uid())
  ));

create policy "members can read their membership" on public.controller_memberships
  for select to authenticated using (user_id = (select auth.uid()));

create policy "members can read installation" on public.installations
  for select to authenticated using (
    exists (select 1 from public.controller_memberships m
      where m.controller_id = installations.controller_id and m.user_id = (select auth.uid()))
  );

create policy "owners can manage scenes" on public.scenes
  for all to authenticated
  using (owner_id = (select auth.uid()) and exists (
    select 1 from public.controller_memberships m
    where m.controller_id = scenes.controller_id and m.user_id = (select auth.uid())
  ))
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.controller_memberships m
    where m.controller_id = scenes.controller_id and m.user_id = (select auth.uid())
  ));

create policy "owners can manage schedules" on public.schedules
  for all to authenticated
  using (owner_id = (select auth.uid()) and exists (
    select 1 from public.controller_memberships m
    where m.controller_id = schedules.controller_id and m.user_id = (select auth.uid())
  ))
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.controller_memberships m
    where m.controller_id = schedules.controller_id and m.user_id = (select auth.uid())
  ));

create policy "members can read their tenants" on public.tenants
  for select to authenticated using (exists (
    select 1 from public.controllers c
    join public.controller_memberships m on m.controller_id = c.id
    where c.tenant_id = tenants.id and m.user_id = (select auth.uid())
  ));
