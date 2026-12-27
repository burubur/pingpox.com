-- Add an additional superuser account, identified by the SHA-256 of the
-- normalized email. The plaintext email is intentionally not stored in this
-- repository.

create extension if not exists pgcrypto with schema extensions;

-- Same definition as before, with one additional hash in the allowlist.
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
  ) in (
    '76e0b8033a165ca29c4e58ca69c7f0a280b0798cdd29b27675666e00a1956e41',
    '2b2586c0895a8afcf06bf4799148e73a81d1030617211122287332d1feff0cb8'
  );
$$;

revoke all on function public.is_hardcoded_superuser_email(text) from public, anon, authenticated;

-- Backfill: make sure every matching auth user has a profile row marked superuser.
insert into public.profiles (id, email, full_name, avatar_url, role, active_role)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
  u.raw_user_meta_data ->> 'avatar_url',
  'superuser',
  'superuser'
from auth.users u
where public.is_hardcoded_superuser_email(u.email)
on conflict (id) do update
set role = 'superuser',
    active_role = 'superuser';

-- Backfill the multi-role table so the account holds superuser (and normal_user).
insert into public.user_roles (user_id, role)
select u.id, 'superuser'
from auth.users u
where public.is_hardcoded_superuser_email(u.email)
on conflict (user_id, role) do nothing;

insert into public.user_roles (user_id, role)
select u.id, 'normal_user'
from auth.users u
where public.is_hardcoded_superuser_email(u.email)
on conflict (user_id, role) do nothing;
