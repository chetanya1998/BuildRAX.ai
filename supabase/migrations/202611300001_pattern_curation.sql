create table public.pattern_curation_runs (
  day date primary key,
  discussions jsonb not null check (jsonb_typeof(discussions) = 'array' and jsonb_array_length(discussions) <= 10),
  candidates jsonb not null check (jsonb_typeof(candidates) = 'array' and jsonb_array_length(candidates) <= 10),
  created_at timestamptz not null default now()
);

alter table public.pattern_curation_runs enable row level security;
revoke all on public.pattern_curation_runs from public, anon, authenticated;
grant select, insert on public.pattern_curation_runs to service_role;

create policy pattern_curation_service_read on public.pattern_curation_runs for select to service_role using (true);
create policy pattern_curation_service_insert on public.pattern_curation_runs for insert to service_role with check (true);
