-- Online, owner-managed records. Never include these tables in generic MCP exports.
create table public.personal_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 500),
  state text not null default 'private' check (state in ('suggested','private','shared')),
  habit_id text,
  goal_id text,
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);
create index personal_memories_owner on public.personal_memories(user_id, state, updated_at desc);
alter table public.personal_memories enable row level security;
create policy owner_memories on public.personal_memories for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.capture_review_counts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pending_count integer not null check (pending_count >= 0),
  workout_count integer not null default 0 check (workout_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.capture_review_counts enable row level security;
create policy owner_counts on public.capture_review_counts for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.personal_memories, public.capture_review_counts from public, anon;
grant select, insert, update, delete on public.personal_memories, public.capture_review_counts to authenticated, service_role;
