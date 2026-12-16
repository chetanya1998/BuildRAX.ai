create or replace function public.account_usage(target_user uuid)
returns table (plan text, project_limit integer, projects_used integer, credits_limit integer, credits_used integer, resets_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with period as (select date_trunc('month', statement_timestamp() at time zone 'UTC') as month_start)
  select limits.plan, limits.project_limit,
    (select count(*)::integer from public.projects where created_by = target_user and deleted_at is null),
    limits.monthly_credits,
    (select count(*)::integer from public.generation_jobs where user_id = target_user and mode = 'provider' and status = 'completed' and created_at >= (period.month_start at time zone 'UTC')) +
    (select count(*)::integer from public.ai_edit_credits where user_id = target_user and created_at >= (period.month_start at time zone 'UTC')),
    ((period.month_start + interval '1 month') at time zone 'UTC')
  from public.plan_limits limits cross join period
  where limits.plan = public.account_plan(target_user);
$$;

create or replace function public.assert_ai_credit(target_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare access record;
begin
  if target_user is null then raise exception 'An account is required' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ai-credit:' || target_user::text, 0));
  select * into access from public.account_usage(target_user);
  -- Hold capacity for active work without displaying a debit.
  if access.credits_used + (select count(*) from public.generation_jobs
    where user_id = target_user and mode = 'provider' and status in ('queued','running')
    and created_at >= access.resets_at - interval '1 month') >=  access.credits_limit then
    raise exception 'Monthly AI credit allocation reached:%', greatest(1, ceil(extract(epoch from (access.resets_at - clock_timestamp())))::integer)
      using errcode = 'P0001';
  end if;
end;
$$;
