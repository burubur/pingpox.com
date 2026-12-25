-- Enforce the owner account as superuser by SHA-256 of the normalized email.
-- The plaintext email is intentionally not stored in this repository.

create extension if not exists pgcrypto with schema extensions;

create or replace function public.is_hardcoded_superuser_email(p_email text)
returns boolean
language sql
immutable
security definer
set search_path = public, extensions
as $$
  select encode(
    extensions.digest(
      convert_to(lower(trim(coalesce(p_email, ''))), 'UTF8'),
      'sha256'
    ),
    'hex'
  ) = '76e0b8033a165ca29c4e58ca69c7f0a280b0798cdd29b27675666e00a1956e41';
$$;

revoke all on function public.is_hardcoded_superuser_email(text) from public, anon, authenticated;

-- SECURITY DEFINER lookup by auth user id. profiles.email is not used, because
-- the owner of a profile row can edit that column.
create or replace function public.is_hardcoded_superuser_user(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth, extensions
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = p_id
      and public.is_hardcoded_superuser_email(u.email)
  );
$$;

-- The role-lock trigger stays SECURITY INVOKER, so it must be allowed to call this.
revoke all on function public.is_hardcoded_superuser_user(uuid) from public;
grant execute on function public.is_hardcoded_superuser_user(uuid) to authenticated, anon, service_role;

create or replace function private.enforce_hardcoded_superuser()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  if public.is_hardcoded_superuser_user(new.id) then
    new.role := 'superuser';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_hardcoded_superuser() from public, anon, authenticated;

-- BEFORE triggers fire in name order. This name sorts after
-- profiles_prevent_role_change, so the role lock sees the caller's NEW.role
-- first, and this trigger then forces superuser for the owner.
drop trigger if exists profiles_zz_enforce_hardcoded_superuser on public.profiles;
create trigger profiles_zz_enforce_hardcoded_superuser
before insert or update on public.profiles
for each row
execute function private.enforce_hardcoded_superuser();

-- Keep the role lock, but do not reject a role change on the owner row.
-- The later enforce trigger restores superuser, including when the owner
-- updates other profile fields while the stored role is not yet superuser.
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
  end if;
  return new;
end;
$$;

revoke all on function private.prevent_role_change() from public, anon, authenticated;

update public.profiles p
set role = 'superuser'
from auth.users u
where p.id = u.id
  and public.is_hardcoded_superuser_email(u.email)
  and p.role is distinct from 'superuser';

insert into public.profiles (id, email, full_name, avatar_url, role)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
  u.raw_user_meta_data ->> 'avatar_url',
  'superuser'
from auth.users u
where public.is_hardcoded_superuser_email(u.email)
on conflict (id) do update
set role = 'superuser';
