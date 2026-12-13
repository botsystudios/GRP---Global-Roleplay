create sequence if not exists public.grp_player_number_seq start 1;

create table if not exists public.grp_players (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  grp_id text not null unique default ('GRP-' || lpad(nextval('public.grp_player_number_seq')::text, 6, '0')),
  roblox_user_id text unique,
  roblox_username text,
  roblox_display_name text,
  roblox_profile_url text,
  roblox_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint grp_players_roblox_link_consistency check (
    (roblox_user_id is null and roblox_verified_at is null)
    or (roblox_user_id is not null and roblox_verified_at is not null)
  )
);

create table if not exists public.grp_player_oauth_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  state_hash text not null unique,
  code_verifier text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists grp_player_oauth_states_expires_at_idx
  on public.grp_player_oauth_states (expires_at);

alter table public.grp_submissions
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists grp_submissions_user_created_idx
  on public.grp_submissions (user_id, created_at desc);

grant usage, select on sequence public.grp_player_number_seq to service_role;

alter table public.grp_players enable row level security;
alter table public.grp_player_oauth_states enable row level security;
alter table public.grp_submissions enable row level security;

revoke all on public.grp_players from anon, authenticated;
grant select on public.grp_players to authenticated;
drop policy if exists "Players can read their own GRP profile" on public.grp_players;
create policy "Players can read their own GRP profile"
  on public.grp_players for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.grp_player_oauth_states from anon, authenticated;

revoke all on public.grp_submissions from anon, authenticated;
grant select (id, submission_type, status, public_reference, created_at, updated_at)
  on public.grp_submissions to authenticated;
drop policy if exists "Players can read their own submissions" on public.grp_submissions;
create policy "Players can read their own submissions"
  on public.grp_submissions for select to authenticated
  using ((select auth.uid()) = user_id);
