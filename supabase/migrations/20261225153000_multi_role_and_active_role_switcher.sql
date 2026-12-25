-- Multi-role accounts (#95) and active role switcher (#96)
-- Adds normal_user & guest roles, many-to-many public.user_roles,
-- profiles.active_role, and public.switch_active_role(text) RPC.

-- 1. Update public.profiles.role constraint to allow all 6 roles and default to normal_user.
do $$
declare
  v_con record;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_attribute a
      on a.attrelid = c.conrelid
     and a.attnum = any(c.conkey)
    where c.conrelid = 'public.profiles'::regclass
      and c.contype = 'c'
      and a.attname = 'role'
  loop
    execute format('alter table public.profiles drop constraint if exists %I', v_con.conname);
  end loop;
end;
$$;

alter table public.profiles
  alter column role set default 'normal_user';

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('superuser', 'event_organizer', 'trainer', 'trainee', 'normal_user', 'guest'));

-- 2. Add active_role on public.profiles and backfill from role.
alter table public.profiles
  add column if not exists active_role text not null default 'normal_user';

alter table public.profiles
  drop constraint if exists profiles_active_role_check;

alter table public.profiles
  add constraint profiles_active_role_check
  check (active_role in ('superuser', 'event_organizer', 'trainer', 'trainee', 'normal_user', 'guest'));

update public.profiles
set active_role = role
where active_role is distinct from role;

-- 3. Create many-to-many public.user_roles table.
create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('superuser', 'event_organizer', 'trainer', 'trainee', 'normal_user', 'guest')),
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

alter table public.user_roles enable row level security;

-- 4. Helper: true when user is either the hardcoded owner or holds 'superuser' in user_roles.
create or replace function public.is_superuser_user(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth, extensions
as $$
  select public.is_hardcoded_superuser_user(p_id)
    or exists (
      select 1
      from public.user_roles ur
      where ur.user_id = p_id
        and ur.role = 'superuser'
    );
$$;

revoke all on function public.is_superuser_user(uuid) from public;
grant execute on function public.is_superuser_user(uuid) to authenticated, anon, service_role;

-- 5. RLS policies on public.user_roles.
drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own"
  on public.user_roles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_roles_superuser_select" on public.user_roles;
create policy "user_roles_superuser_select"
  on public.user_roles
  for select
  to authenticated
  using (public.is_superuser_user((select auth.uid())));

drop policy if exists "user_roles_superuser_insert" on public.user_roles;
create policy "user_roles_superuser_insert"
  on public.user_roles
  for insert
  to authenticated
  with check (public.is_superuser_user((select auth.uid())));

drop policy if exists "user_roles_superuser_delete" on public.user_roles;
create policy "user_roles_superuser_delete"
  on public.user_roles
  for delete
  to authenticated
  using (public.is_superuser_user((select auth.uid())));

-- Prevent removing 'superuser' from the hardcoded owner account.
create or replace function private.protect_hardcoded_superuser_role()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  if old.role = 'superuser' and public.is_hardcoded_superuser_user(old.user_id) then
    raise exception 'hardcoded superuser role cannot be removed';
  end if;
  return old;
end;
$$;

revoke all on function private.protect_hardcoded_superuser_role() from public, anon, authenticated;

drop trigger if exists user_roles_protect_hardcoded_superuser on public.user_roles;
create trigger user_roles_protect_hardcoded_superuser
before delete on public.user_roles
for each row
execute function private.protect_hardcoded_superuser_role();

-- 6. Backfill public.user_roles from existing profiles and auth.users.
insert into public.user_roles (user_id, role)
select p.id, p.role
from public.profiles p
on conflict (user_id, role) do nothing;

insert into public.user_roles (user_id, role)
select p.id, 'normal_user'
from public.profiles p
on conflict (user_id, role) do nothing;

insert into public.user_roles (user_id, role)
select u.id, 'superuser'
from auth.users u
where public.is_hardcoded_superuser_user(u.id)
on conflict (user_id, role) do nothing;

update public.profiles p
set role = 'superuser',
    active_role = 'superuser'
from auth.users u
where p.id = u.id
  and public.is_hardcoded_superuser_user(u.id);

-- 7. Seed user_roles automatically whenever a profile row is inserted.
create or replace function private.seed_user_roles_on_profile_insert()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  insert into public.user_roles (user_id, role)
  values (new.id, 'normal_user')
  on conflict (user_id, role) do nothing;

  if new.role is not null then
    insert into public.user_roles (user_id, role)
    values (new.id, new.role)
    on conflict (user_id, role) do nothing;
  end if;

  if public.is_hardcoded_superuser_user(new.id) then
    insert into public.user_roles (user_id, role)
    values (new.id, 'superuser')
    on conflict (user_id, role) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function private.seed_user_roles_on_profile_insert() from public, anon, authenticated;

drop trigger if exists profiles_seed_user_roles on public.profiles;
create trigger profiles_seed_user_roles
after insert on public.profiles
for each row
execute function private.seed_user_roles_on_profile_insert();

-- Update handle_new_user so new users default to normal_user (or superuser for hardcoded owner).
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_role text;
begin
  v_role := case
    when public.is_hardcoded_superuser_user(new.id) then 'superuser'
    else 'normal_user'
  end;

  insert into public.profiles (id, email, full_name, avatar_url, role, active_role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    v_role,
    v_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

-- Keep enforce_hardcoded_superuser forcing profiles.role = 'superuser',
-- while allowing superuser to switch profiles.active_role on UPDATE.
create or replace function private.enforce_hardcoded_superuser()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  if public.is_hardcoded_superuser_user(new.id) then
    new.role := 'superuser';
    if tg_op = 'INSERT' then
      new.active_role := 'superuser';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_hardcoded_superuser() from public, anon, authenticated;

-- 8. Update role-lock trigger: keep profiles.role locked, allow active_role changes only to held roles, guest, or any role for superusers.
create or replace function private.prevent_role_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.role is distinct from old.role
       and not public.is_hardcoded_superuser_user(new.id) then
      raise exception 'role cannot be changed by the signed-in user';
    end if;
    if new.id is distinct from old.id then
      raise exception 'id cannot be changed by the signed-in user';
    end if;
    if new.active_role is distinct from old.active_role then
      if not public.is_superuser_user(new.id)
         and new.active_role <> 'guest'
         and not exists (
           select 1
           from public.user_roles ur
           where ur.user_id = new.id
             and ur.role = new.active_role
         ) then
        raise exception 'active_role_not_granted';
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.prevent_role_change() from public, anon, authenticated;

-- 9. SECURITY DEFINER RPC to switch active_role for the current authenticated user.
create or replace function public.switch_active_role(p_role text)
returns text
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if p_role not in ('superuser', 'event_organizer', 'trainer', 'trainee', 'normal_user', 'guest') then
    raise exception 'invalid_role';
  end if;

  if public.is_superuser_user(v_uid) or p_role = 'guest' then
    v_allowed := true;
  else
    select exists (
      select 1
      from public.user_roles ur
      where ur.user_id = v_uid
        and ur.role = p_role
    )
    into v_allowed;
  end if;

  if not v_allowed then
    raise exception 'role_not_granted';
  end if;

  update public.profiles
  set active_role = p_role
  where id = v_uid;

  return p_role;
end;
$$;

revoke all on function public.switch_active_role(text) from public, anon;
grant execute on function public.switch_active_role(text) to authenticated;
