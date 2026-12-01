-- Wordrace schema.
-- Public (realtime) tables: rooms, players  -> browser may SELECT, never write.
-- Private tables: room_secrets, guesses     -> RLS on with no policies; only the
-- server (service-role key) can read/write them. The answer never reaches a browser
-- until the round is finished.

create table if not exists public.rooms (
  code            text primary key check (code ~ '^[A-Z2-9]{6}$'),
  host_player_id  uuid,
  status          text not null default 'lobby' check (status in ('lobby','countdown','playing','finished')),
  round           int  not null default 0,
  start_at        timestamptz,
  ended_at        timestamptz,
  revealed_answer text,                -- filled only when a round finishes
  revealed_synonym text,
  revealed_meaning text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.players (
  id            uuid primary key default gen_random_uuid(),
  room_code     text not null references public.rooms(code) on delete cascade,
  name          text not null check (char_length(name) between 1 and 16),
  rows          jsonb not null default '[]'::jsonb,   -- color patterns only, e.g. ["cpaaa", ...]
  status        text not null default 'waiting' check (status in ('waiting','playing','solved','failed')),
  solved_ms     int,
  finished_at   timestamptz,
  hints_used    int not null default 0,
  hints_locked  boolean not null default false,
  ready         boolean not null default false,  -- tapped "Ready" for the next round
  score         int not null default 0,
  wins          int not null default 0,
  joined_at     timestamptz not null default now(),
  last_seen     timestamptz not null default now()
);
create index if not exists players_room_idx on public.players(room_code);

create table if not exists public.room_secrets (
  code     text primary key references public.rooms(code) on delete cascade,
  round    int  not null,
  answer   text not null,
  used     text[] not null default '{}'   -- answers already played in this room
);

create table if not exists public.player_tokens (
  player_id  uuid primary key references public.players(id) on delete cascade,
  token_hash text not null
);

create table if not exists public.guesses (
  id         bigint generated always as identity primary key,
  room_code  text not null references public.rooms(code) on delete cascade,
  player_id  uuid not null references public.players(id) on delete cascade,
  round      int  not null,
  idx        int  not null check (idx between 0 and 5),
  word       text not null,
  pattern    text not null,
  created_at timestamptz not null default now(),
  unique (player_id, round, idx)
);

alter table public.rooms        enable row level security;
alter table public.players      enable row level security;
alter table public.room_secrets enable row level security;
alter table public.guesses      enable row level security;
alter table public.player_tokens enable row level security;

-- Browsers can read room + player state (no secrets live there).
drop policy if exists "rooms readable" on public.rooms;
create policy "rooms readable" on public.rooms for select to anon, authenticated using (true);
drop policy if exists "players readable" on public.players;
create policy "players readable" on public.players for select to anon, authenticated using (true);

revoke all on public.room_secrets from anon, authenticated;
revoke all on public.guesses      from anon, authenticated;
revoke all on public.player_tokens from anon, authenticated;
revoke insert, update, delete on public.rooms, public.players from anon, authenticated;

-- Realtime change feed for the two public tables.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'rooms') then
    alter publication supabase_realtime add table public.rooms;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'players') then
    alter publication supabase_realtime add table public.players;
  end if;
end $$;
