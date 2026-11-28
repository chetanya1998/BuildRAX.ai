-- Paid access is granted by a trusted operator. Browser roles cannot change plans.
create table public.account_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null check (plan = 'pro'),
  active_until timestamptz not null
);
alter table public.account_entitlements enable row level security;
revoke all on public.account_entitlements from public, anon, authenticated;
grant select, insert, update, delete on public.account_entitlements to service_role;

create index distribution_generation_month_idx on public.generation_jobs (user_id, created_at)
  where mode = 'provider' and user_id is not null;
create index distribution_generation_cache_idx on public.generation_jobs (subject_key, request_checksum, completed_at desc)
  where status = 'completed' and mode = 'provider';

create or replace function public.lease_generation_job(
  worker_id uuid,
  target_job uuid,
  target_subject text,
  provider_name text,
  lease_seconds integer,
  max_concurrency integer,
  max_cost_units integer
)
returns table(job_id uuid, request_payload jsonb, generation_mode text, resume_stage text, run_version integer, attempts integer)
language plpgsql security definer set search_path = '' as $$
declare target public.generation_jobs%rowtype;
begin
  if worker_id is null or target_job is null or target_subject !~ '^[a-f0-9]{64}$'
    or char_length(provider_name) not between 1 and 80 or lease_seconds not between 5 and 300
    or max_concurrency not between 1 and 1000 or max_cost_units not between 0 and 1000000 then
    raise exception 'Invalid generation lease request' using errcode = '22023';
  end if;
  delete from public.generation_capacity_leases where leased_until <= clock_timestamp();
  update public.generation_jobs gj set status = case when gj.cancel_requested then 'cancelled' when gj.attempts >= 12 then 'failed' else 'queued' end,
    error_class = case when gj.attempts >= 12 and not gj.cancel_requested then 'attempt_limit' else null end,
    error_message = case when gj.attempts >= 12 and not gj.cancel_requested then 'Generation could not be completed after several attempts.' else null end,
    lease_owner = null, leased_until = null, updated_at = clock_timestamp()
    where status = 'running' and leased_until <= clock_timestamp();

  select * into target from public.generation_jobs
    where id = target_job and subject_key = target_subject for update;
  if target.id is null or target.status <> 'queued' or target.cancel_requested or target.attempts >= 12 then return; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('generation-provider:' || provider_name));
  if (select count(*) from public.generation_capacity_leases where provider = provider_name) >= max_concurrency
    or coalesce((select sum(cost_units) from public.generation_capacity_leases where provider = provider_name), 0)
      + target.estimated_cost_units > max_cost_units then
    return;
  end if;

  update public.generation_jobs as gj set status = 'running', lease_owner = worker_id,
    leased_until = clock_timestamp() + make_interval(secs => lease_seconds),
    attempts = gj.attempts + 1, updated_at = clock_timestamp()
    where gj.id = target.id returning gj.* into target;
  insert into public.generation_capacity_leases(job_id, provider, lease_owner, run_version, cost_units, leased_until)
    values(target.id, provider_name, worker_id, target.run_version, target.estimated_cost_units, target.leased_until);
  return query select target.id, target.request_payload, target.mode, target.current_stage, target.run_version, target.attempts;
end;
$$;

create or replace function public.list_queued_generation_jobs(batch_limit integer default 2)
returns table(id uuid, subject_key text)
language plpgsql security definer set search_path = '' as $$
begin
  if batch_limit not between 1 and 10 then raise exception 'Invalid generation batch limit' using errcode = '22023'; end if;
  delete from public.generation_capacity_leases where leased_until <= clock_timestamp();
  update public.generation_jobs gj set status = case when gj.cancel_requested then 'cancelled' when gj.attempts >= 12 then 'failed' else 'queued' end,
    error_class = case when gj.attempts >= 12 and not gj.cancel_requested then 'attempt_limit' else null end,
    error_message = case when gj.attempts >= 12 and not gj.cancel_requested then 'Generation could not be completed after several attempts.' else null end,
    lease_owner = null, leased_until = null, updated_at = clock_timestamp()
    where status = 'running' and leased_until <= clock_timestamp();
  return query select gj.id, gj.subject_key from public.generation_jobs gj
    where gj.status = 'queued' order by gj.created_at asc limit batch_limit;
end;
$$;

create function public.create_distribution_generation_job(
  target_subject text, target_user uuid, target_workspace uuid, idempotency uuid,
  request_checksum text, request_payload jsonb, generation_mode text, estimated_cost_units integer,
  subject_request_limit integer, workspace_request_limit integer, window_seconds integer, queue_limit integer,
  free_monthly_limit integer, pro_monthly_limit integer
)
returns table(job_id uuid, job_status text, job_progress integer, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  month_start timestamp := date_trunc('month', clock_timestamp() at time zone 'UTC');
  monthly_limit integer;
begin
  if generation_mode not in ('deterministic', 'provider')
    or (generation_mode = 'provider' and (target_user is null or estimated_cost_units <> 1))
    or (generation_mode = 'deterministic' and estimated_cost_units <> 0)
    or free_monthly_limit not between 1 and 10000 or pro_monthly_limit not between free_monthly_limit and 10000 then
    raise exception 'Invalid distribution generation request' using errcode = '22023';
  end if;

  -- Serialize admission around the global queue check, and share the old RPC's idempotency lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('generation-queue'));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('generation-subject:' || target_subject));
  if generation_mode = 'provider' and not exists (
    select 1 from public.generation_jobs j where j.subject_key = target_subject and j.idempotency_key = idempotency
  ) then
    monthly_limit := case when exists (select 1 from public.account_entitlements e
      where e.user_id = target_user and e.plan = 'pro' and e.active_until > clock_timestamp())
      then pro_monthly_limit else free_monthly_limit end;
    if (select count(*) from public.generation_jobs j where j.user_id = target_user and j.mode = 'provider'
      and j.created_at >= (month_start at time zone 'UTC')) >= monthly_limit then
      raise exception 'Monthly allocation reached:%', greatest(1, ceil(extract(epoch from (
        ((month_start + interval '1 month') at time zone 'UTC') - clock_timestamp()
      )))::integer) using errcode = 'P0001';
    end if;
  end if;
  return query select * from public.create_generation_job(target_subject, target_user, target_workspace, idempotency,
    request_checksum, request_payload, generation_mode, estimated_cost_units, subject_request_limit, workspace_request_limit, window_seconds, queue_limit);
end;
$$;

create function public.read_cached_generation_synthesis(target_job uuid, target_subject text, cache_version text)
returns jsonb language sql security definer set search_path = '' stable as $$
  select stage.payload -> 'ir'
  from public.generation_jobs current_job
  join public.generation_jobs prior on prior.subject_key = current_job.subject_key
    and prior.user_id = current_job.user_id and prior.request_checksum = current_job.request_checksum
    and prior.id <> current_job.id and prior.status = 'completed' and prior.mode = 'provider'
  join public.generation_job_stages stage on stage.job_id = prior.id and stage.stage = 'synthesis'
  where current_job.id = target_job and current_job.subject_key = target_subject and current_job.mode = 'provider'
    and prior.completed_at > statement_timestamp() - interval '15 minutes'
    and stage.payload ->> 'cacheVersion' = cache_version
    and stage.payload ->> 'cacheHit' = 'false'
  order by prior.completed_at desc limit 1;
$$;

revoke execute on function public.create_distribution_generation_job(text, uuid, uuid, uuid, text, jsonb, text, integer, integer, integer, integer, integer, integer, integer),
  public.read_cached_generation_synthesis(uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_distribution_generation_job(text, uuid, uuid, uuid, text, jsonb, text, integer, integer, integer, integer, integer, integer, integer),
  public.read_cached_generation_synthesis(uuid, text, text) to service_role;
