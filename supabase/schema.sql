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
