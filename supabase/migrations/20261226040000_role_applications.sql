-- Role application flow (#97): Trainee, Trainer, Event Organizer.
-- Users submit pending applications; superusers review them and, on approval,
-- the requested role is granted in public.user_roles. Existing #95/#96 schema
-- (profiles.active_role, switch_active_role) is left in place for compatibility.

create table if not exists public.role_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  requested_role text not null
    check (requested_role in ('trainee', 'trainer', 'event_organizer')),
  club_name text not null,
  note text not null,
  public_contact text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint role_applications_club_name_len
    check (char_length(btrim(club_name)) between 2 and 80),
  constraint role_applications_note_len
    check (char_length(btrim(note)) between 8 and 800),
  constraint role_applications_public_contact_len
    check (
      public_contact is null
      or char_length(btrim(public_contact)) between 1 and 120
    )
);

create unique index if not exists role_applications_pending_unique
  on public.role_applications (user_id, requested_role)
  where status = 'pending';

create index if not exists role_applications_user_id_idx
  on public.role_applications (user_id, created_at desc);

create index if not exists role_applications_status_idx
  on public.role_applications (status, created_at desc);

alter table public.role_applications enable row level security;

drop trigger if exists role_applications_set_updated_at on public.role_applications;
create trigger role_applications_set_updated_at
before update on public.role_applications
for each row
execute function private.set_updated_at();

create or replace function public.user_holds_role(p_id uuid, p_role text)
returns boolean
language sql
stable
security definer
set search_path = public, auth, extensions
as $$
  select
    case
      when p_id is null then false
      when p_id is distinct from auth.uid()
        and not public.is_superuser_user(auth.uid()) then false
      else
        exists (
          select 1
          from public.user_roles ur
          where ur.user_id = p_id
            and ur.role = p_role
        )
        or exists (
          select 1
          from public.profiles p
          where p.id = p_id
            and p.role = p_role
        )
        or (
          p_role = 'superuser'
          and public.is_superuser_user(p_id)
        )
    end;
$$;

revoke all on function public.user_holds_role(uuid, text) from public;
grant execute on function public.user_holds_role(uuid, text) to authenticated, service_role;

create or replace function private.role_applications_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'not_authenticated';
  end if;

  new.club_name := btrim(new.club_name);
  new.note := btrim(new.note);
  if new.public_contact is not null then
    new.public_contact := nullif(btrim(new.public_contact), '');
  end if;
  if new.requested_role is distinct from 'event_organizer' then
    new.public_contact := null;
  elsif new.public_contact is not null
    and new.public_contact ~ '(?:\+?\d[\d[:space:]().-]{7,}\d)' then
    raise exception 'public_contact_not_allowed';
  end if;

  new.status := 'pending';
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.review_note := null;

  if new.requested_role not in ('trainee', 'trainer', 'event_organizer') then
    raise exception 'invalid_requested_role';
  end if;

  if public.user_holds_role(new.user_id, new.requested_role) then
    raise exception 'role_already_held';
  end if;

  return new;
end;
$$;

revoke all on function private.role_applications_before_insert() from public, anon, authenticated;

drop trigger if exists role_applications_before_insert on public.role_applications;
create trigger role_applications_before_insert
before insert on public.role_applications
for each row
execute function private.role_applications_before_insert();

drop policy if exists "role_applications_select_own" on public.role_applications;
create policy "role_applications_select_own"
  on public.role_applications
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "role_applications_superuser_select" on public.role_applications;
create policy "role_applications_superuser_select"
  on public.role_applications
  for select
  to authenticated
  using (public.is_superuser_user((select auth.uid())));

drop policy if exists "role_applications_insert_own" on public.role_applications;
create policy "role_applications_insert_own"
  on public.role_applications
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and requested_role in ('trainee', 'trainer', 'event_organizer')
    and not public.user_holds_role((select auth.uid()), requested_role)
  );

-- Superusers need applicant display names when reviewing applications.
drop policy if exists "profiles_superuser_select" on public.profiles;
create policy "profiles_superuser_select"
  on public.profiles
  for select
  to authenticated
  using (public.is_superuser_user((select auth.uid())));

revoke all on table public.role_applications from public, anon;
grant select, insert on table public.role_applications to authenticated;
grant all on table public.role_applications to service_role;

create or replace function public.review_role_application(
  p_application_id uuid,
  p_decision text,
  p_review_note text default null
)
returns public.role_applications
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.role_applications;
  v_note text := nullif(btrim(coalesce(p_review_note, '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if not public.is_superuser_user(v_uid) then
    raise exception 'not_superuser';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'invalid_decision';
  end if;

  select *
    into v_row
  from public.role_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'application_not_found';
  end if;

  if v_row.status is distinct from 'pending' then
    raise exception 'application_not_pending';
  end if;

  update public.role_applications
  set
    status = p_decision,
    reviewed_by = v_uid,
    reviewed_at = now(),
    review_note = v_note,
    updated_at = now()
  where id = p_application_id
  returning * into v_row;

  if p_decision = 'approved' then
    insert into public.user_roles (user_id, role, granted_by)
    values (v_row.user_id, v_row.requested_role, v_uid)
    on conflict (user_id, role) do nothing;
  end if;

  return v_row;
end;
$$;

revoke all on function public.review_role_application(uuid, text, text) from public, anon;
grant execute on function public.review_role_application(uuid, text, text) to authenticated;
