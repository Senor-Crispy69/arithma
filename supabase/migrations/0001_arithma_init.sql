-- ============================================================================
-- Arithma Production Schema + Anti-Cheat Validation + Strict RLS + RPCs
-- Mirrors src/engine/types.ts, src/engine/community.ts, src/state/storage.ts
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Public Profiles (public leaderboard identity ONLY — NO private settings)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique,
  xp bigint not null default 0 check (xp >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_handle_format check (
    handle is null or handle ~ '^[a-z0-9_]{2,20}$'
  )
);

-- Auto-create profile row on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. Private User Sync State (strictly owner-only: prefs, mastery, pbs, etc.)
-- ----------------------------------------------------------------------------
create table if not exists public.user_sync_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  schema_version integer not null default 1 check (schema_version = 1),
  meta jsonb not null default '{}'::jsonb,
  prefs jsonb not null default '{}'::jsonb,
  pbs jsonb not null default '{}'::jsonb,
  op_stats jsonb not null default '{}'::jsonb,
  mastery jsonb not null default '{}'::jsonb,
  factoring_mastery jsonb not null default '{}'::jsonb,
  amc_mastery jsonb not null default '{}'::jsonb,
  carry_mastery jsonb not null default '{}'::jsonb,
  activity jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Runs (leaderboards read only completed valid runs; no keystrokes here)
-- ----------------------------------------------------------------------------
create table if not exists public.runs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  id text not null check (length(id) between 1 and 128),
  mode text not null check (mode in ('sprint', 'practice', 'carry', 'factoring', 'amc')),
  started_at timestamptz not null,
  duration_ms integer not null check (duration_ms >= 0 and duration_ms <= 3600000),
  untimed boolean not null default false,
  duration_seconds integer not null check (duration_seconds >= 0 and duration_seconds <= 3600),
  preset text not null check (length(preset) between 1 and 160),
  config_label text not null check (length(config_label) between 1 and 240),
  fingerprint text,
  solved_count integer not null check (solved_count >= 0 and solved_count <= 20000),
  avg_ms integer not null check (avg_ms >= 0 and avg_ms <= 3600000),
  ppm numeric(8, 2) generated always as (
    case
      when duration_ms > 0 then round((solved_count::numeric * 60000.0) / duration_ms::numeric, 2)
      else 0
    end
  ) stored,
  xp integer not null default 0 check (xp >= 0 and xp <= 100000),
  is_pb boolean not null default false,
  drill boolean not null default false,
  incomplete boolean not null default false,
  hints_used integer not null default 0 check (hints_used >= 0),
  reveals integer not null default 0 check (reveals >= 0),
  slowest_op text check (slowest_op is null or slowest_op in ('add', 'sub', 'mul', 'div')),
  per_op_avg_ms jsonb,
  scope jsonb,
  contest_difficulty text check (
    contest_difficulty is null or contest_difficulty in ('early', 'mid', 'late', 'mixed')
  ),
  contest_target_label text,
  metrics jsonb,
  replay_truncated boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Server-side anti-cheat & BOARD_DURATIONS validation trigger
create or replace function public.validate_run_bounds()
returns trigger
language plpgsql
as $$
declare
  valid_duration boolean := false;
  computed_ppm numeric;
begin
  -- Reject future-dated runs beyond 5 min clock skew
  if new.started_at > now() + interval '5 minutes' then
    raise exception 'Run started_at cannot be in the future';
  end if;

  -- Reject pre-2020 spoofed timestamps
  if new.started_at < '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'Run started_at is out of valid range';
  end if;

  -- Completed scored runs must satisfy exact BOARD_DURATIONS & speed bounds
  if not new.incomplete and new.solved_count > 0 then
    if new.duration_ms < 1000 then
      raise exception 'Completed scored runs must be at least 1000ms';
    end if;

    if new.untimed then
      if new.duration_seconds <> 0 then
        raise exception 'Untimed runs must have duration_seconds = 0';
      end if;
    else
      if new.duration_ms <> new.duration_seconds * 1000 then
        raise exception 'Timed runs must have duration_ms = duration_seconds * 1000';
      end if;
    end if;

    valid_duration := case new.mode
      when 'sprint'    then new.duration_seconds in (30, 60, 120, 180, 300)
      when 'practice'  then new.duration_seconds in (0, 30, 60, 120, 180, 300)
      when 'carry'     then new.duration_seconds in (0, 60, 120, 180, 300)
      when 'factoring' then new.duration_seconds in (0, 60, 120, 180, 300)
      when 'amc'       then new.duration_seconds in (0, 120, 300, 600)
      else false
    end;

    if not valid_duration then
      raise exception 'Invalid duration_seconds (%) for mode %', new.duration_seconds, new.mode;
    end if;

    if new.solved_count > new.duration_ms then
      raise exception 'Solved count cannot exceed duration_ms';
    end if;

    computed_ppm := (new.solved_count::numeric * 60000.0) / new.duration_ms::numeric;
    if computed_ppm > 300.0 or new.avg_ms < 150 then
      raise exception 'Run exceeds plausible human speed bounds (ppm=%, avg_ms=%)', computed_ppm, new.avg_ms;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_run_bounds on public.runs;
create trigger trg_validate_run_bounds
  before insert or update on public.runs
  for each row execute function public.validate_run_bounds();

create index if not exists idx_runs_leaderboard
  on public.runs (mode, duration_seconds, preset, started_at desc, ppm desc)
  where incomplete = false and solved_count > 0;

create index if not exists idx_runs_user_started
  on public.runs (user_id, started_at desc);

-- ----------------------------------------------------------------------------
-- 4. Private Run Replays (STRICTLY OWNER-ONLY — Keystrokes stay private)
-- ----------------------------------------------------------------------------
create table if not exists public.run_replays (
  user_id uuid not null,
  run_id text not null,
  events jsonb not null default '[]'::jsonb,
  truncated boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, run_id),
  foreign key (user_id, run_id) references public.runs(user_id, id) on delete cascade,
  constraint replay_events_is_array check (jsonb_typeof(events) = 'array'),
  constraint replay_events_max_len check (jsonb_array_length(events) <= 4096)
);

-- ----------------------------------------------------------------------------
-- 5. Friendships (symmetric pair uniqueness, participant-only visibility)
-- ----------------------------------------------------------------------------
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id)
);

create unique index if not exists idx_friendships_unique_pair
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists idx_friendships_requester on public.friendships (requester_id, status);
create index if not exists idx_friendships_addressee on public.friendships (addressee_id, status);

-- Updated-at touch trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_sync_state_updated_at on public.user_sync_state;
create trigger trg_user_sync_state_updated_at before update on public.user_sync_state
  for each row execute function public.set_updated_at();

drop trigger if exists trg_friendships_updated_at on public.friendships;
create trigger trg_friendships_updated_at before update on public.friendships
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Row-Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_sync_state enable row level security;
alter table public.runs enable row level security;
alter table public.run_replays enable row level security;
alter table public.friendships enable row level security;

-- profiles: anyone can read handles/xp for leaderboards; only owner can write
drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public" on public.profiles
  for select using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- user_sync_state: strictly owner-only
drop policy if exists "sync_state_owner_all" on public.user_sync_state;
create policy "sync_state_owner_all" on public.user_sync_state
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- runs: owner reads/writes all own runs; public reads ONLY completed scored runs of users with a handle
drop policy if exists "runs_select_own_or_public_scored" on public.runs;
create policy "runs_select_own_or_public_scored" on public.runs
  for select using (
    auth.uid() = user_id
    or (
      incomplete = false
      and solved_count > 0
      and exists (
        select 1 from public.profiles p
        where p.id = runs.user_id and p.handle is not null
      )
    )
  );

drop policy if exists "runs_insert_own" on public.runs;
create policy "runs_insert_own" on public.runs
  for insert with check (auth.uid() = user_id);

drop policy if exists "runs_update_own" on public.runs;
create policy "runs_update_own" on public.runs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "runs_delete_own" on public.runs;
create policy "runs_delete_own" on public.runs
  for delete using (auth.uid() = user_id);

-- run_replays: STRICTLY owner-only (keystrokes NEVER leak publicly)
drop policy if exists "replays_owner_all" on public.run_replays;
create policy "replays_owner_all" on public.run_replays
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- friendships: participants only; requester inserts pending; addressee accepts
drop policy if exists "friendships_select_participant" on public.friendships;
create policy "friendships_select_participant" on public.friendships
  for select using (auth.uid() in (requester_id, addressee_id));

drop policy if exists "friendships_insert_requester" on public.friendships;
create policy "friendships_insert_requester" on public.friendships
  for insert with check (
    auth.uid() = requester_id
    and status = 'pending'
  );

drop policy if exists "friendships_update_participant" on public.friendships;
create policy "friendships_update_participant" on public.friendships
  for update using (auth.uid() in (requester_id, addressee_id))
  with check (
    (auth.uid() = addressee_id and status in ('accepted', 'blocked'))
    or (auth.uid() = requester_id and status = 'blocked')
  );

drop policy if exists "friendships_delete_participant" on public.friendships;
create policy "friendships_delete_participant" on public.friendships
  for delete using (auth.uid() in (requester_id, addressee_id));

-- ----------------------------------------------------------------------------
-- 7. Leaderboard & Friend Activity RPCs (matches src/engine/community.ts)
-- ----------------------------------------------------------------------------
create or replace function public.get_leaderboard(
  p_mode text,
  p_duration integer default null,      -- null = 'all', 0 = untimed, else seconds
  p_preset text default null,           -- null or '' = all presets
  p_since timestamptz default null,     -- client local midnight boundary (null = All-time)
  p_scope text default 'global',        -- 'global' | 'friends'
  p_limit integer default 100
)
returns table (
  rank bigint,
  user_id uuid,
  handle text,
  mode text,
  started_at timestamptz,
  duration_ms integer,
  untimed boolean,
  duration_seconds integer,
  preset text,
  solved_count integer,
  avg_ms integer,
  ppm numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with allowed_users as (
    select p.id, p.handle
    from public.profiles p
    where p.handle is not null
      and (
        p_scope = 'global'
        or p.id = auth.uid()
        or exists (
          select 1 from public.friendships f
          where f.status = 'accepted'
            and (
              (f.requester_id = auth.uid() and f.addressee_id = p.id)
              or (f.addressee_id = auth.uid() and f.requester_id = p.id)
            )
        )
      )
  ),
  best_per_player as (
    select distinct on (r.user_id)
      r.user_id,
      u.handle,
      r.mode,
      r.started_at,
      r.duration_ms,
      r.untimed,
      r.duration_seconds,
      r.preset,
      r.solved_count,
      r.avg_ms,
      r.ppm
    from public.runs r
    join allowed_users u on u.id = r.user_id
    where r.incomplete = false
      and r.solved_count > 0
      and r.mode = p_mode
      and (p_duration is null or r.duration_seconds = p_duration)
      and (p_preset is null or p_preset = '' or r.preset = p_preset)
      and (p_since is null or r.started_at >= p_since)
      and r.started_at <= now()
    order by r.user_id, r.ppm desc, r.solved_count desc, r.avg_ms asc, r.started_at desc
  )
  select
    rank() over (order by b.ppm desc, b.solved_count desc, b.avg_ms asc) as rank,
    b.user_id,
    b.handle,
    b.mode,
    b.started_at,
    b.duration_ms,
    b.untimed,
    b.duration_seconds,
    b.preset,
    b.solved_count,
    b.avg_ms,
    b.ppm
  from best_per_player b
  order by b.ppm desc, b.solved_count desc, b.avg_ms asc, b.handle asc
  limit greatest(1, least(coalesce(p_limit, 100), 250));
$$;

create or replace function public.get_friend_activity(p_limit integer default 20)
returns table (
  user_id uuid,
  handle text,
  mode text,
  started_at timestamptz,
  duration_ms integer,
  untimed boolean,
  duration_seconds integer,
  preset text,
  solved_count integer,
  avg_ms integer,
  ppm numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.user_id,
    p.handle,
    r.mode,
    r.started_at,
    r.duration_ms,
    r.untimed,
    r.duration_seconds,
    r.preset,
    r.solved_count,
    r.avg_ms,
    r.ppm
  from public.runs r
  join public.profiles p on p.id = r.user_id
  where r.incomplete = false
    and r.solved_count > 0
    and p.handle is not null
    and (
      r.user_id = auth.uid()
      or exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and (
            (f.requester_id = auth.uid() and f.addressee_id = r.user_id)
            or (f.addressee_id = auth.uid() and f.requester_id = r.user_id)
          )
      )
    )
  order by r.started_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

grant execute on function public.get_leaderboard(text, integer, text, timestamptz, text, integer) to anon, authenticated;
grant execute on function public.get_friend_activity(integer) to authenticated;
