create table if not exists public.fight_night_relay (
  id bigserial primary key,
  channel text not null,
  sender text not null,
  message jsonb not null,
  at bigint not null
);

create index if not exists fight_night_relay_at on public.fight_night_relay (at);

alter table public.fight_night_relay enable row level security;
revoke all on public.fight_night_relay from anon, authenticated;
grant select, insert, delete on public.fight_night_relay to service_role;
grant usage, select on sequence public.fight_night_relay_id_seq to service_role;

notify pgrst, 'reload schema';
