create table public.fight_night_players (
  wallet text primary key check (wallet ~ '^0x[0-9a-f]{40}$'),
  name text not null,
  attempts integer not null default 0 check (attempts >= 0),
  first_win_attempts integer check (first_win_attempts between 1 and attempts),
  first_win_at timestamptz,
  check ((first_win_attempts is null) = (first_win_at is null))
);

create table public.fight_night_attempts (
  wallet text not null references public.fight_night_players (wallet),
  attempt_id text not null check (attempt_id ~ '^[0-9a-z]{8,16}-[0-9a-z]{12,16}$'),
  primary key (wallet, attempt_id)
);

create index fight_night_winner_order
  on public.fight_night_players (first_win_attempts, first_win_at, wallet)
  where first_win_attempts is not null;

alter table public.fight_night_players enable row level security;
alter table public.fight_night_attempts enable row level security;
revoke all on public.fight_night_players, public.fight_night_attempts from public, anon, authenticated;
grant select, insert, update on public.fight_night_players to service_role;
grant select, insert on public.fight_night_attempts to service_role;

create function public.fight_night_record_attempt(
  p_wallet text, p_attempt_id text, p_action text, p_name text
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  player public.fight_night_players%rowtype;
  display_name text;
begin
  if p_wallet is null or p_wallet !~ '^0x[0-9a-f]{40}$' or
     p_attempt_id is null or p_attempt_id !~ '^[0-9a-z]{8,16}-[0-9a-z]{12,16}$' or
     p_action is null or p_action not in ('start', 'win') then
    return 'invalid';
  end if;
  display_name := coalesce(nullif(left(btrim(regexp_replace(p_name, '[[:cntrl:]]', '', 'g')), 24), ''), 'Fighter');

  if p_action = 'start' then
    insert into public.fight_night_players (wallet, name)
      values (p_wallet, display_name) on conflict (wallet) do nothing;
  end if;

  select * into player from public.fight_night_players where wallet = p_wallet for update;
  if not found then return 'unknown_attempt'; end if;
  if player.first_win_at is not null then return 'recorded'; end if;

  if p_action = 'start' then
    insert into public.fight_night_attempts (wallet, attempt_id)
      values (p_wallet, p_attempt_id) on conflict (wallet, attempt_id) do nothing;
    if found then
      update public.fight_night_players set attempts = player.attempts + 1
        where wallet = p_wallet;
    end if;
  else
    if not exists (
      select 1 from public.fight_night_attempts where wallet = p_wallet and attempt_id = p_attempt_id
    ) then return 'unknown_attempt'; end if;
    update public.fight_night_players
      set first_win_attempts = player.attempts, first_win_at = transaction_timestamp(), name = display_name
      where wallet = p_wallet;
  end if;
  return 'recorded';
end;
$$;

revoke all on function public.fight_night_record_attempt(text, text, text, text) from public, anon, authenticated;
grant execute on function public.fight_night_record_attempt(text, text, text, text) to service_role;

notify pgrst, 'reload schema';
