-- MediAssist: doctor registration, approval workflow and administrator dashboard.
-- Run this entire file in Supabase SQL Editor. Safe to re-run.

create table if not exists public.user_data (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.user_data enable row level security;

drop policy if exists "own rows select" on public.user_data;
drop policy if exists "own rows insert" on public.user_data;
drop policy if exists "own rows update" on public.user_data;
drop policy if exists "own rows delete" on public.user_data;
drop policy if exists "approved users select own rows" on public.user_data;
drop policy if exists "approved users insert own rows" on public.user_data;
drop policy if exists "approved users update own rows" on public.user_data;
drop policy if exists "approved users delete own rows" on public.user_data;

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

create table if not exists public.doctor_approvals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.doctor_approvals enable row level security;
revoke all on public.doctor_approvals from anon, authenticated;

-- Registration fields shown in the Admin dashboard.
create table if not exists public.doctor_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  doctor_name text,
  pmdc_number text,
  cnic text,
  phone text,
  created_at timestamptz not null default now()
);
alter table public.doctor_profiles enable row level security;
revoke all on public.doctor_profiles from anon, authenticated;

-- Existing accounts remain approved so current users are not locked out.
insert into public.doctor_approvals(user_id, status)
select id, 'approved' from auth.users
on conflict (user_id) do nothing;

-- Copy profile details from Supabase Auth metadata on registration.
create or replace function public.create_pending_doctor_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.doctor_profiles(user_id, doctor_name, pmdc_number, cnic, phone)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'doctor_name', ''),
    nullif(new.raw_user_meta_data ->> 'pmdc_number', ''),
    nullif(new.raw_user_meta_data ->> 'cnic', ''),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (user_id) do update set
    doctor_name = excluded.doctor_name,
    pmdc_number = excluded.pmdc_number,
    cnic = excluded.cnic,
    phone = excluded.phone;

  if lower(coalesce(new.email, '')) = lower('chatai110022@gmail.com') then
    insert into public.app_admins(user_id) values (new.id)
    on conflict (user_id) do nothing;
    insert into public.doctor_approvals(user_id, status)
    values (new.id, 'approved')
    on conflict (user_id) do update set status = 'approved';
  else
    insert into public.doctor_approvals(user_id, status)
    values (new.id, 'pending')
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_pending_approval on auth.users;
create trigger on_auth_user_created_pending_approval
after insert on auth.users
for each row execute function public.create_pending_doctor_approval();

-- Bootstrap the owner account if it has already registered.
insert into public.app_admins(user_id)
select id from auth.users where lower(email) = lower('chatai110022@gmail.com')
on conflict (user_id) do nothing;

insert into public.doctor_approvals(user_id, status)
select id, 'approved' from auth.users where lower(email) = lower('chatai110022@gmail.com')
on conflict (user_id) do update set status = 'approved';

-- Backfill profile data for users who registered before this profile table existed.
insert into public.doctor_profiles(user_id, doctor_name, pmdc_number, cnic, phone)
select id,
  nullif(raw_user_meta_data ->> 'doctor_name', ''),
  nullif(raw_user_meta_data ->> 'pmdc_number', ''),
  nullif(raw_user_meta_data ->> 'cnic', ''),
  nullif(raw_user_meta_data ->> 'phone', '')
from auth.users
on conflict (user_id) do nothing;

create or replace function public.is_current_user_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.app_admins a where a.user_id = (select auth.uid()));
$$;

create or replace function public.is_current_user_approved()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_current_user_admin() or exists (
    select 1 from public.doctor_approvals d
    where d.user_id = (select auth.uid()) and d.status = 'approved'
  );
$$;

create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  created_at timestamptz,
  is_admin boolean,
  approval_status text,
  doctor_name text,
  pmdc_number text,
  cnic text,
  phone text
)
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Administrator access required';
  end if;
  return query
    select u.id, u.email::text, u.created_at,
      exists(select 1 from public.app_admins a where a.user_id = u.id),
      coalesce((select d.status from public.doctor_approvals d where d.user_id = u.id), 'pending'),
      p.doctor_name, p.pmdc_number, p.cnic, p.phone
    from auth.users u
    left join public.doctor_profiles p on p.user_id = u.id
    order by u.created_at desc;
end;
$$;

create or replace function public.admin_set_doctor_approval(target_user_id uuid, new_status text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Administrator access required';
  end if;
  if new_status not in ('approved','rejected') then
    raise exception 'Invalid approval status';
  end if;
  if target_user_id = (select auth.uid()) and new_status <> 'approved' then
    raise exception 'You cannot reject your own administrator account';
  end if;
  insert into public.doctor_approvals(user_id,status,reviewed_by,reviewed_at)
  values (target_user_id,new_status,(select auth.uid()),now())
  on conflict (user_id) do update
    set status = excluded.status, reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at;
end;
$$;

create or replace function public.admin_set_user_role(target_user_id uuid, make_admin boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Administrator access required';
  end if;
  if target_user_id is null then raise exception 'A user must be selected'; end if;
  if make_admin then
    insert into public.app_admins(user_id) values (target_user_id)
    on conflict (user_id) do nothing;
    insert into public.doctor_approvals(user_id,status,reviewed_by,reviewed_at)
    values (target_user_id,'approved',(select auth.uid()),now())
    on conflict (user_id) do update
      set status='approved', reviewed_by=(select auth.uid()), reviewed_at=now();
  else
    if target_user_id = (select auth.uid()) then
      raise exception 'You cannot remove your own administrator role';
    end if;
    delete from public.app_admins where user_id = target_user_id;
  end if;
end;
$$;

-- RLS blocks pending/rejected doctors from synced clinical records.
create policy "approved users select own rows" on public.user_data
for select to authenticated
using (auth.uid() = user_id and public.is_current_user_approved());

create policy "approved users insert own rows" on public.user_data
for insert to authenticated
with check (auth.uid() = user_id and public.is_current_user_approved());

create policy "approved users update own rows" on public.user_data
for update to authenticated
using (auth.uid() = user_id and public.is_current_user_approved())
with check (auth.uid() = user_id and public.is_current_user_approved());

create policy "approved users delete own rows" on public.user_data
for delete to authenticated
using (auth.uid() = user_id and public.is_current_user_approved());

revoke all on function public.is_current_user_admin() from public, anon;
revoke all on function public.is_current_user_approved() from public, anon;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_doctor_approval(uuid, text) from public, anon;
revoke all on function public.admin_set_user_role(uuid, boolean) from public, anon;
grant execute on function public.is_current_user_admin() to authenticated;
grant execute on function public.is_current_user_approved() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_doctor_approval(uuid, text) to authenticated;
grant execute on function public.admin_set_user_role(uuid, boolean) to authenticated;

-- Main administrator email: chatai110022@gmail.com
