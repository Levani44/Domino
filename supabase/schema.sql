-- Only the domino Edge Function (service role) touches these tables; no policies on purpose, so the public keys see nothing.
create table if not exists public.domino_rooms (
  code text primary key, v integer not null default 1, state jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.domino_log (
  id bigint generated always as identity primary key, kind text not null check (kind in ('flag','hand')),
  code text, data jsonb not null, created_at timestamptz not null default now());
alter table public.domino_rooms enable row level security;
alter table public.domino_log enable row level security;
revoke all on public.domino_rooms, public.domino_log from anon, authenticated;
grant select, insert, update, delete on public.domino_rooms, public.domino_log to service_role;

-- Players, their phones, and the standings.
create table if not exists public.domino_players (
  id integer generated always as identity primary key, name text not null, name_key text not null unique,
  admin boolean not null default false, created_at timestamptz not null default now());
create table if not exists public.domino_devices (
  hash text primary key, player integer not null references public.domino_players on delete cascade, created_at timestamptz not null default now());
create table if not exists public.domino_links (
  hash text primary key, player integer references public.domino_players on delete cascade, admin boolean not null default false, expires_at timestamptz not null);
-- A reset only adds a season; the games of earlier ones stay as the archive.
create table if not exists public.domino_seasons (n integer primary key, started_at timestamptz not null default now());
insert into public.domino_seasons (n) values (1) on conflict do nothing;
create table if not exists public.domino_games (
  id uuid primary key, season integer not null references public.domino_seasons, code text, roster jsonb not null,
  win smallint not null check (win in (0, 1)), double boolean not null default false, by35 boolean not null default false,
  hidden boolean not null default false, ended_at timestamptz not null default now());
create index if not exists domino_games_season on public.domino_games (season, ended_at);
create index if not exists domino_devices_player on public.domino_devices (player);
create index if not exists domino_links_player on public.domino_links (player);
alter table public.domino_players enable row level security;
alter table public.domino_devices enable row level security;
alter table public.domino_links enable row level security;
alter table public.domino_seasons enable row level security;
alter table public.domino_games enable row level security;
revoke all on public.domino_players, public.domino_devices, public.domino_links, public.domino_seasons, public.domino_games from anon, authenticated;
grant select, insert, update, delete on public.domino_players, public.domino_devices, public.domino_links, public.domino_seasons, public.domino_games to service_role;

-- False = a name the owner has entered that no phone uses yet.
alter table public.domino_players add column if not exists claimed boolean not null default false;
update public.domino_players p set claimed = true where exists (select 1 from public.domino_devices d where d.player = p.id);

-- What the owner has chosen, for example the rules of new tables.
create table if not exists public.domino_settings (key text primary key, value jsonb not null);
alter table public.domino_settings enable row level security;
revoke all on public.domino_settings from anon, authenticated;
grant select, insert, update, delete on public.domino_settings to service_role;

-- Messages with which two phones connect their voice. Gone after a few minutes; what is said never passes through here.
create table if not exists public.domino_voice (
  id bigint generated always as identity primary key, code text not null references public.domino_rooms on delete cascade,
  from_seat smallint not null, to_seat smallint not null, data jsonb not null, created_at timestamptz not null default now());
create index if not exists domino_voice_to on public.domino_voice (code, to_seat, id);
create index if not exists domino_voice_age on public.domino_voice (created_at);
alter table public.domino_voice enable row level security;
revoke all on public.domino_voice from anon, authenticated;
grant select, insert, update, delete on public.domino_voice to service_role;
