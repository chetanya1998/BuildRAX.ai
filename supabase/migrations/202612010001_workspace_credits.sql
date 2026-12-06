create table public.plan_limits (
  plan text primary key check (plan in ('free', 'pro')),
  project_limit integer check (project_limit > 0),
  monthly_credits integer not null check (monthly_credits between 1 and 10000)
);
insert into public.plan_limits values ('free', 3, 100), ('pro', null, 1000);
alter table public.plan_limits enable row level security;
revoke all on public.plan_limits from public, anon, authenticated;
grant select, update on public.plan_limits to service_role;

create index projects_active_creator_idx on public.projects (created_by) where deleted_at is null;

create table public.ai_edit_credits (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, request_id)
);
create index ai_edit_credits_month_idx on public.ai_edit_credits (user_id, created_at);
alter table public.ai_edit_credits enable row level security;
revoke all on public.ai_edit_credits from public, anon, authenticated;
grant select, delete on public.ai_edit_credits to service_role;

create function public.account_plan(target_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.account_entitlements
    where user_id = target_user and plan = 'pro' and active_until > statement_timestamp())
  then 'pro' else 'free' end;
$$;

create function public.account_usage(target_user uuid)
returns table (plan text, project_limit integer, projects_used integer, credits_limit integer, credits_used integer, resets_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with period as (select date_trunc('month', statement_timestamp() at time zone 'UTC') as month_start)
  select limits.plan, limits.project_limit,
    (select count(*)::integer from public.projects where created_by = target_user and deleted_at is null),
    limits.monthly_credits,
    (select count(*)::integer from public.generation_jobs where user_id = target_user and mode = 'provider' and created_at >= (period.month_start at time zone 'UTC')) +
    (select count(*)::integer from public.ai_edit_credits where user_id = target_user and created_at >= (period.month_start at time zone 'UTC')),
    ((period.month_start + interval '1 month') at time zone 'UTC')
  from public.plan_limits limits cross join period
  where limits.plan = public.account_plan(target_user);
$$;

create function public.enforce_workspace_project_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare access record;
begin
  if new.deleted_at is not null then return new; end if;
  if tg_op = 'UPDATE' then
    if old.deleted_at is null and old.created_by = new.created_by then return new; end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('project-limit:' || new.created_by::text, 0));
  select * into access from public.account_usage(new.created_by);
  if access.project_limit is not null and access.projects_used >= access.project_limit then
    raise exception 'Architecture workspace limit reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger enforce_workspace_project_limit before insert or update of deleted_at, created_by on public.projects
for each row execute function public.enforce_workspace_project_limit();

create function public.assert_ai_credit(target_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare access record;
begin
  if target_user is null then raise exception 'An account is required' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ai-credit:' || target_user::text, 0));
  select * into access from public.account_usage(target_user);
  if access.credits_used >= access.credits_limit then
    raise exception 'Monthly AI credit allocation reached:%', greatest(1, ceil(extract(epoch from (access.resets_at - clock_timestamp())))::integer)
      using errcode = 'P0001';
  end if;
end;
$$;

create function public.enforce_generation_credit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.mode = 'provider' and new.user_id is not null then perform public.assert_ai_credit(new.user_id); end if;
  return new;
end;
$$;
create trigger enforce_generation_credit before insert on public.generation_jobs
for each row execute function public.enforce_generation_credit();

create function public.admit_ai_edit(target_user uuid, request_uuid uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if target_user is null or request_uuid is null then raise exception 'Invalid credit request' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ai-credit:' || target_user::text, 0));
  if exists (select 1 from public.ai_edit_credits where user_id = target_user and request_id = request_uuid) then return false; end if;
  perform public.assert_ai_credit(target_user);
  insert into public.ai_edit_credits(user_id, request_id) values (target_user, request_uuid);
  return true;
end;
$$;

create function public.create_credit_generation_job(
  target_subject text, target_user uuid, target_workspace uuid, idempotency uuid,
  request_checksum text, request_payload jsonb, generation_mode text, estimated_cost_units integer,
  subject_request_limit integer, workspace_request_limit integer, window_seconds integer, queue_limit integer
)
returns table(job_id uuid, job_status text, job_progress integer, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
begin
  if generation_mode = 'provider' and target_user is null then
    raise exception 'An account is required' using errcode = '42501';
  end if;
  if (generation_mode = 'provider' and estimated_cost_units is distinct from 1)
    or (generation_mode = 'deterministic' and estimated_cost_units is distinct from 0) then
    raise exception 'Invalid generation cost' using errcode = '22023';
  end if;
  return query select * from public.create_generation_job(target_subject, target_user, target_workspace, idempotency,
    request_checksum, request_payload, generation_mode, estimated_cost_units, subject_request_limit,
    workspace_request_limit, window_seconds, queue_limit);
end;
$$;

revoke execute on function public.account_plan(uuid), public.account_usage(uuid), public.enforce_workspace_project_limit(),
  public.assert_ai_credit(uuid), public.enforce_generation_credit(), public.admit_ai_edit(uuid, uuid),
  public.create_credit_generation_job(text, uuid, uuid, uuid, text, jsonb, text, integer, integer, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.account_usage(uuid), public.admit_ai_edit(uuid, uuid),
  public.create_credit_generation_job(text, uuid, uuid, uuid, text, jsonb, text, integer, integer, integer, integer, integer)
  to service_role;
