begin;
create extension if not exists pgtap with schema extensions;
set local search_path to extensions, public, auth;
select plan(11);

insert into auth.users (id, email) values
  ('60000000-0000-4000-8000-000000000001', 'distribution-first@example.invalid'),
  ('60000000-0000-4000-8000-000000000002', 'distribution-second@example.invalid');

create function pg_temp.admit(subject text, account uuid, attempt uuid, mode text default 'provider')
returns uuid language sql as $$
  select job_id from public.create_distribution_generation_job(subject, account, null, attempt,
    public.canonical_jsonb_sha256('{"request":{"prompt":"A test architecture payload"},"mode":"auto"}'::jsonb),
    '{"request":{"prompt":"A test architecture payload"},"mode":"auto"}'::jsonb,
    mode, case when mode = 'provider' then 1 else 0 end, 20, 100, 600, 100, 1, 2);
$$;

select ok(not has_table_privilege('authenticated', 'public.account_entitlements', 'INSERT'), 'users cannot grant paid entitlements');
select ok(not has_function_privilege('anon', 'public.read_cached_generation_synthesis(uuid,text,text)', 'EXECUTE'), 'anonymous callers cannot query the cache RPC');
select throws_ok($$select pg_temp.admit(repeat('a',64), null, gen_random_uuid())$$, '22023', 'Invalid distribution generation request', 'guest cannot get provider admission');

create temp table distribution_test_jobs (name text primary key, id uuid not null);
insert into distribution_test_jobs values ('first', pg_temp.admit(encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000001', 'UTF8'), 'sha256'), 'hex'), '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003'));

select is(pg_temp.admit(encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000001', 'UTF8'), 'sha256'), 'hex'), '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003'),
  (select id from distribution_test_jobs where name = 'first'), 'idempotency survives exhaustion of a monthly allowance');
select throws_like($$select pg_temp.admit(encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000001', 'UTF8'), 'sha256'), 'hex'), '60000000-0000-4000-8000-000000000001', gen_random_uuid())$$, 'Monthly allocation reached:%', 'free account has its monthly cap enforced');
insert into public.account_entitlements values ('60000000-0000-4000-8000-000000000001', 'pro', now() + interval '1 day');
insert into distribution_test_jobs values ('second', pg_temp.admit(encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000001', 'UTF8'), 'sha256'), 'hex'), '60000000-0000-4000-8000-000000000001', gen_random_uuid()));
select throws_like($$select pg_temp.admit(encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000001', 'UTF8'), 'sha256'), 'hex'), '60000000-0000-4000-8000-000000000001', gen_random_uuid())$$, 'Monthly allocation reached:%', 'pro account has a higher but finite allowance');
insert into distribution_test_jobs values ('other', pg_temp.admit(encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000002', 'UTF8'), 'sha256'), 'hex'), '60000000-0000-4000-8000-000000000002', gen_random_uuid()));

update public.generation_jobs set status='completed', completed_at=now() where id=(select id from distribution_test_jobs where name='first');
insert into public.generation_job_stages (job_id, stage, payload, checksum)
  select id, 'synthesis', '{"ir":{"sample":true},"cacheVersion":"v1","cacheHit":false}'::jsonb, repeat('f',64) from distribution_test_jobs where name='first';

select is(public.read_cached_generation_synthesis((select id from distribution_test_jobs where name='second'), encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000001', 'UTF8'), 'sha256'), 'hex'), 'v1'), '{"sample":true}'::jsonb, 'identical requests can reuse completed synthesis for the same account');
select is(public.read_cached_generation_synthesis((select id from distribution_test_jobs where name='other'), encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000002', 'UTF8'), 'sha256'), 'hex'), 'v1'), null::jsonb, 'identical prompts never cross account boundaries');
select is(public.read_cached_generation_synthesis((select id from distribution_test_jobs where name='second'), encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000001', 'UTF8'), 'sha256'), 'hex'), 'v2'), null::jsonb, 'updated policy or model versions invalidate cached synthesis');

update public.generation_jobs set status='running', attempts=12, leased_until=now() - interval '1 minute'
  where id=(select id from distribution_test_jobs where name='other');
select is((select count(*)::integer from public.lease_generation_job(gen_random_uuid(), (select id from distribution_test_jobs where name='other'), encode(extensions.digest(convert_to('user:60000000-0000-4000-8000-000000000002', 'UTF8'), 'sha256'), 'hex'), 'openai'::text, 55, 4, 100)), 0, 'an exhausted expired lease cannot start another provider call');
select is((select status from public.generation_jobs where id=(select id from distribution_test_jobs where name='other')), 'failed', 'an exhausted lease releases space in the queue');

select * from finish();
rollback;
