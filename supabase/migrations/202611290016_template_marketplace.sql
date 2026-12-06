create table public.template_marketplace_runs (
  day date primary key,
  entries jsonb not null check (case when jsonb_typeof(entries) = 'array' then jsonb_array_length(entries) <= 12 else false end)
);

alter table public.template_marketplace_runs enable row level security;
revoke all on public.template_marketplace_runs from public, anon, authenticated;
grant select, insert on public.template_marketplace_runs to service_role;
