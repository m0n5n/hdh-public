-- 고도화 단계(학교 통합 로그인, 자동 연동)용 표 초안.
-- migrations 폴더가 아니므로 적용되지 않는다. 학교와 연동 방식을 정한 뒤 새 마이그레이션으로 옮긴다.

create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item text not null check (item in ('records', 'activities', 'affiliation', 'anonymous_stats')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table public.sync_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('academic', 'extracurricular')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  result text check (result in ('ok', 'partial', 'failed')),
  detail jsonb not null default '{}'::jsonb
);

alter table public.consents enable row level security;
alter table public.sync_logs enable row level security;

create policy "본인 동의" on public.consents
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 연동 기록 보기" on public.sync_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);
