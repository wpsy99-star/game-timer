-- 7.77 감각 타이머 공유 순위표 테이블
create table if not exists public.leaderboard_records (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(trim(nickname)) between 1 and 20),
  mode text not null check (mode in ('sensory', 'blind', 'visible')),
  elapsed_ms integer not null check (elapsed_ms between 100 and 60000),
  display_seconds text not null,
  deviation_ms integer not null,
  abs_deviation_ms integer not null,
  is_exact_777 boolean not null default false,
  is_perfect_zero_ms boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_leaderboard_rank
  on public.leaderboard_records (abs_deviation_ms asc, created_at asc);

create index if not exists idx_leaderboard_mode_rank
  on public.leaderboard_records (mode, abs_deviation_ms asc, created_at asc);

alter table public.leaderboard_records enable row level security;

-- Publishable(anon) 키를 사용할 경우 아래 정책을 함께 적용하세요.
-- (Secret / service_role 키를 사용할 때는 정책 없이도 서버에서 접근 가능합니다.)
drop policy if exists "Allow public read leaderboard" on public.leaderboard_records;
create policy "Allow public read leaderboard"
  on public.leaderboard_records
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public insert leaderboard" on public.leaderboard_records;
create policy "Allow public insert leaderboard"
  on public.leaderboard_records
  for insert
  to anon, authenticated
  with check (
    char_length(trim(nickname)) between 1 and 20
    and mode in ('sensory', 'blind', 'visible')
    and elapsed_ms between 100 and 60000
  );
