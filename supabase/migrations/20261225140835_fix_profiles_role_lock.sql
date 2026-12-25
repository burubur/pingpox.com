
-- The UPDATE policy subquery on public.profiles recursed under RLS, so every
-- owner update failed. Keep owner-only USING/WITH CHECK, and block role/id
-- changes by anon/authenticated with a BEFORE UPDATE trigger.
drop policy if exists "profiles_update_own" on public.profiles;

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ( (select auth.uid()) = id )
  with check ( (select auth.uid()) = id );

create or replace function private.prevent_role_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.role is distinct from old.role then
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

drop trigger if exists profiles_prevent_role_change on public.profiles;
create trigger profiles_prevent_role_change
before update on public.profiles
for each row
execute function private.prevent_role_change();
