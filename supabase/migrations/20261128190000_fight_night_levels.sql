alter table public.fight_night_players
  add column best_level integer not null default 0 check (best_level between 0 and 10),
  add column best_ms integer check (best_ms > 0),
  add column best_at timestamptz;

alter table public.fight_night_attempts
  add column level integer not null default 1 check (level between 1 and 10),
  add column started_at timestamptz not null default transaction_timestamp(),
  add column won boolean not null default false;

update public.fight_night_players
  set best_level = 1, best_at = first_win_at
  where first_win_at is not null;

create index fight_night_level_order
  on public.fight_night_players (best_level desc, best_ms asc nulls last, best_at, wallet)
  where best_level > 0;

grant update on public.fight_night_attempts to service_role;

create function public.fight_night_record_bout(
  p_wallet text, p_attempt_id text, p_action text, p_name text, p_level integer, p_ms integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  player public.fight_night_players%rowtype;
  attempt public.fight_night_attempts%rowtype;
  display_name text;
  allowed integer;
  gap_ms bigint;
  took integer;
begin
  if p_wallet is null or p_wallet !~ '^0x[0-9a-f]{40}$' or
     p_action is null or p_action not in ('start', 'win', 'me') or
     p_attempt_id is null or p_attempt_id !~ '^[0-9a-z]{8,16}-[0-9a-z]{12,16}$' then
    return jsonb_build_object('result', 'invalid');
  end if;
  display_name := coalesce(nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g')), 24), ''), 'Fighter');

  if p_action = 'me' then
    select * into player from public.fight_night_players where wallet = p_wallet;
    if not found then
      return jsonb_build_object('result', 'recorded', 'level', 1, 'best', 0, 'best_ms', null);
    end if;
    return jsonb_build_object('result', 'recorded', 'level', least(10, player.best_level + 1),
      'best', player.best_level, 'best_ms', player.best_ms);
  end if;

  if p_action = 'start' then
    insert into public.fight_night_players (wallet, name)
      values (p_wallet, display_name) on conflict (wallet) do nothing;
  end if;

  select * into player from public.fight_night_players where wallet = p_wallet for update;
  if not found then return jsonb_build_object('result', 'unknown_attempt'); end if;
  allowed := least(10, player.best_level + 1);

  if p_action = 'start' then
    insert into public.fight_night_attempts (wallet, attempt_id, level)
      values (p_wallet, p_attempt_id, least(greatest(coalesce(p_level, 1), 1), allowed))
      on conflict (wallet, attempt_id) do nothing;
    if found then
      update public.fight_night_players set attempts = player.attempts + 1 where wallet = p_wallet;
    end if;
    return jsonb_build_object('result', 'recorded', 'level', allowed, 'best', player.best_level, 'best_ms', player.best_ms);
  end if;

  select * into attempt from public.fight_night_attempts
    where wallet = p_wallet and attempt_id = p_attempt_id for update;
  if not found then return jsonb_build_object('result', 'unknown_attempt'); end if;

  if not attempt.won then
    gap_ms := floor(extract(epoch from (clock_timestamp() - attempt.started_at)) * 1000);
    if gap_ms < 20000 then return jsonb_build_object('result', 'too_fast'); end if;
    took := case
      when p_ms is not null and p_ms >= 10000 and p_ms <= gap_ms + 5000 then p_ms
      else least(gap_ms, 2000000)::integer
    end;
    update public.fight_night_attempts set won = true
      where wallet = p_wallet and attempt_id = p_attempt_id;
    if player.first_win_at is null then
      update public.fight_night_players
        set first_win_attempts = greatest(1, player.attempts), first_win_at = transaction_timestamp(), name = display_name
        where wallet = p_wallet;
    end if;
    if attempt.level > player.best_level or
       (attempt.level = player.best_level and (player.best_ms is null or took < player.best_ms)) then
      update public.fight_night_players
        set best_level = attempt.level, best_ms = took, best_at = transaction_timestamp(), name = display_name
        where wallet = p_wallet;
      player.best_level := attempt.level;
      player.best_ms := took;
    end if;
  end if;
  return jsonb_build_object('result', 'recorded', 'level', least(10, player.best_level + 1),
    'best', player.best_level, 'best_ms', player.best_ms);
end;
$$;

revoke all on function public.fight_night_record_bout(text, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.fight_night_record_bout(text, text, text, text, integer, integer) to service_role;

notify pgrst, 'reload schema';
