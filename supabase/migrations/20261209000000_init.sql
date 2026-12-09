-- OFFSHORE initial schema. Run once in the Supabase SQL editor (or `supabase db push`).
-- Grants are explicit because the project may have automatic grants disabled.

create table public.surfer_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  location text not null check (char_length(location) between 1 and 100),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  search_radius_miles integer not null check (search_radius_miles between 5 and 150),
  skill_level text not null check (skill_level in ('beginner', 'intermediate', 'advanced')),
  preferred_min_wave_height numeric(4, 1) not null check (preferred_min_wave_height >= 0),
  preferred_max_wave_height numeric(4, 1) not null check (preferred_max_wave_height <= 30),
  board_type text not null check (board_type in ('longboard', 'mid-length', 'fish', 'shortboard', 'soft-top')),
  wave_preference text not null check (wave_preference in ('mellow', 'punchy', 'no-preference')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (preferred_max_wave_height > preferred_min_wave_height)
);

create table public.saved_spots (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  spot_id text not null check (spot_id ~ '^[a-z0-9-]{1,120}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, spot_id)
);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger surfer_profiles_updated_at before update on public.surfer_profiles
  for each row execute function public.set_updated_at();

-- Row-level security ---------------------------------------------------------
alter table public.surfer_profiles enable row level security;
alter table public.saved_spots enable row level security;

create policy "read own profile" on public.surfer_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "create own profile" on public.surfer_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own profile" on public.surfer_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "read own saved spots" on public.saved_spots
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "save own spots" on public.saved_spots
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "unsave own spots" on public.saved_spots
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.surfer_profiles, public.saved_spots from anon, authenticated;
grant usage on schema public to authenticated;
grant select, insert, update on public.surfer_profiles to authenticated;
grant select, insert, delete on public.saved_spots to authenticated;

-- AI advisor rate limiting ---------------------------------------------------
-- No grants or policies on the table: it is reachable only through the function,
-- so users cannot reset their own counters.
create table public.advisor_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index advisor_requests_user_time on public.advisor_requests (user_id, created_at);
create index advisor_requests_time on public.advisor_requests (created_at);
alter table public.advisor_requests enable row level security;
revoke all on public.advisor_requests from anon, authenticated;

-- Limits live here, not in arguments, so a caller cannot loosen them.
create function public.consume_advisor_request() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    return false;
  end if;
  -- Serialise the check-then-insert so parallel requests cannot slip past.
  perform pg_advisory_xact_lock(hashtext('offshore.advisor'));

  if (select count(*) from public.advisor_requests
        where user_id = uid and created_at > now() - interval '10 minutes') >= 10
    or (select count(*) from public.advisor_requests
        where user_id = uid and created_at > now() - interval '1 day') >= 40
    or (select count(*) from public.advisor_requests
        where created_at > now() - interval '1 day') >= 500
  then
    return false;
  end if;

  insert into public.advisor_requests (user_id) values (uid);
  return true;
end $$;

revoke all on function public.consume_advisor_request() from public, anon;
grant execute on function public.consume_advisor_request() to authenticated;
