-- Apply after SUPABASE_INSTALLER_FIRST_SCHEMA.sql; transactional and repeatable.
begin;
drop policy if exists "users can read their profile" on public.profiles;
drop policy if exists "users can create their homeowner profile" on public.profiles;
drop policy if exists "members can read assigned controllers" on public.controllers;
drop policy if exists "members can read their membership" on public.controller_memberships;
drop policy if exists "members can read installation" on public.installations;
drop policy if exists "owners can manage scenes" on public.scenes;
drop policy if exists "owners can manage schedules" on public.schedules;
drop policy if exists "members can read their tenants" on public.tenants;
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

commit;
