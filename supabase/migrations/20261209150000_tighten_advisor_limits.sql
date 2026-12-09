-- Lower the advisor limits: 5 per 10 minutes and 20 per day per user, 100 per day overall.
-- Safe to run on a database that already has the initial migration.

create or replace function public.consume_advisor_request() returns boolean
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
        where user_id = uid and created_at > now() - interval '10 minutes') >= 5
    or (select count(*) from public.advisor_requests
        where user_id = uid and created_at > now() - interval '1 day') >= 20
    or (select count(*) from public.advisor_requests
        where created_at > now() - interval '1 day') >= 100
  then
    return false;
  end if;

  insert into public.advisor_requests (user_id) values (uid);
  return true;
end $$;

revoke all on function public.consume_advisor_request() from public, anon;
grant execute on function public.consume_advisor_request() to authenticated;
