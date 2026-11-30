create table if not exists public.fight_night_queue (
  id smallint primary key default 1 check (id = 1),
  room jsonb not null default '{"queue":{"revision":0,"waiting":[],"active":null},"peers":{}}'::jsonb,
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.fight_night_queue (id) values (1) on conflict (id) do nothing;

alter table public.fight_night_queue enable row level security;
revoke all on public.fight_night_queue from anon, authenticated;
grant select, update on public.fight_night_queue to service_role;

notify pgrst, 'reload schema';
