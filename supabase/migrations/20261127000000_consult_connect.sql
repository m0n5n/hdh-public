-- 상담 연결: 상담 카드 공유(consult_shares), 지도교수 보관, 상담 기록(consult_notes), 교수 제안(consult_proposals), 상담 사용 통계 (2026-11-27)
--
-- 원칙
-- 1. 학생 정보는 학생이 직접 공유를 만들 때만, 정한 기간(최대 30일) 동안만 보인다. 학생은 언제든 끌 수 있다(revoked).
-- 2. 공유 내용은 만드는 순간의 요약판(snapshot)이다. 이름·학번 전체를 넣지 않는다(입학 연도와 숫자, 트랙·과목 코드만).
--    화면(src/lib/consult/share.ts의 ShareSnapshot)과 같은 모양이고, 여기서는 이름·학번 칸이 없는지만 확인한다.
-- 3. 링크를 받은 사람(로그인하지 않은 교수 포함)은 토큰으로 한 건만 읽는 함수(read_consult_share)로만 본다. 표를 직접 읽지 못한다.
-- 4. 지도교수(staff.role = 'advisor')는 링크를 열고 "보관"한 카드만, 만료·취소 전까지 읽는다.
-- 5. 교수·직원의 이름·연락처는 어디에도 저장하지 않는다. 상담한 곳은 역할·부서 이름(place)으로만 적는다.
-- 6. 이 파일은 저장소에만 둔다. 실제 프로젝트 적용(npx supabase db push)은 사람이 확인한 뒤 한다.

-- =========================================================
-- 지도교수인지
-- =========================================================
create or replace function public.is_advisor() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()) and role = 'advisor');
$$;
revoke execute on function public.is_advisor() from public, anon;
grant execute on function public.is_advisor() to authenticated;

-- =========================================================
-- 상담 카드 공유
-- =========================================================
create table public.consult_shares (
  id uuid primary key default gen_random_uuid(),
  -- 링크에 들어가는 열쇠. uuid 두 개(244비트)를 이어 맞히기 어렵게 한다.
  token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  student_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  scopes text[] not null check (cardinality(scopes) between 1 and 4 and scopes <@ array['credits', 'roadmap', 'extracurricular', 'questions']),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object'
    and pg_column_size(snapshot) <= 16384
    and not (snapshot ? 'name')
    and not (snapshot ? 'studentNumber')
    and not (coalesce(snapshot -> 'student', '{}'::jsonb) ? 'name')
    and not (coalesce(snapshot -> 'student', '{}'::jsonb) ? 'studentNumber')
  ),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked boolean not null default false,
  revoked_at timestamptz,
  -- 링크를 열고 보관한 지도교수(학생에게는 몇 명이 보관했는지만 보인다)
  kept_by uuid[] not null default '{}',
  check (expires_at > created_at and expires_at <= created_at + interval '30 days'),
  check (revoked = (revoked_at is not null))
);
create index consult_shares_student_idx on public.consult_shares (student_id, created_at desc);
create index consult_shares_kept_idx on public.consult_shares using gin (kept_by);

alter table public.consult_shares enable row level security;
revoke all on public.consult_shares from anon, authenticated;
-- 학생: 내 공유 보기·만들기·끄기·지우기. 내용(snapshot)과 범위는 만든 뒤 바꾸지 못한다(새로 만든다).
grant select on public.consult_shares to authenticated;
grant insert (scopes, snapshot, expires_at) on public.consult_shares to authenticated;
grant update (revoked, revoked_at) on public.consult_shares to authenticated;
grant delete on public.consult_shares to authenticated;

create policy "내 공유 보기" on public.consult_shares
  for select to authenticated
  using (student_id = (select auth.uid()));
create policy "보관한 카드 보기(지도교수)" on public.consult_shares
  for select to authenticated
  using ((select public.is_advisor()) and (select auth.uid()) = any (kept_by) and not revoked and expires_at > now());
create policy "내 공유 만들기" on public.consult_shares
  for insert to authenticated
  with check (student_id = (select auth.uid()) and not revoked);
-- 끄기만 된다: 아직 켜진 내 공유를 꺼진 상태로만 바꿀 수 있다(다시 켜려면 새로 만든다).
create policy "내 공유 끄기" on public.consult_shares
  for update to authenticated
  using (student_id = (select auth.uid()) and not revoked)
  with check (student_id = (select auth.uid()) and revoked);
create policy "내 공유 지우기" on public.consult_shares
  for delete to authenticated
  using (student_id = (select auth.uid()));

-- 링크로 한 건만 읽기(로그인하지 않아도 된다). 만료·취소면 아무것도 돌려주지 않는다.
create or replace function public.read_consult_share(p_token text)
returns table (share_id uuid, scopes text[], snapshot jsonb, created_at timestamptz, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.scopes, s.snapshot, s.created_at, s.expires_at
  from public.consult_shares s
  where s.token = p_token and not s.revoked and s.expires_at > now()
  limit 1;
$$;
revoke execute on function public.read_consult_share(text) from public;
grant execute on function public.read_consult_share(text) to anon, authenticated;

-- 지도교수가 링크를 열고 "보관"한다. 보관한 교수만 그 카드를 다시 읽을 수 있다(RLS "보관한 카드 보기").
create or replace function public.keep_consult_share(p_token text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept_id uuid;
begin
  if not (select public.is_advisor()) then
    raise exception '지도교수만 보관할 수 있어요' using errcode = 'insufficient_privilege';
  end if;
  update public.consult_shares
    set kept_by = case when (select auth.uid()) = any (kept_by) then kept_by else array_append(kept_by, (select auth.uid())) end
    where token = p_token and not revoked and expires_at > now()
    returning id into kept_id;
  if kept_id is null then
    raise exception '만료됐거나 꺼진 카드예요' using errcode = 'no_data_found';
  end if;
  return kept_id;
end;
$$;
revoke execute on function public.keep_consult_share(text) from public, anon;
grant execute on function public.keep_consult_share(text) to authenticated;

-- =========================================================
-- 상담 기록: 학생 본인만 읽고 쓴다
-- =========================================================
create table public.consult_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  met_on date not null,
  -- 상담한 곳: 역할·부서 이름(예: "지도교수", "학생생활상담센터"). 사람 이름을 적지 않게 화면에서 안내한다.
  place text not null check (char_length(place) between 1 and 60),
  topic text check (topic is null or topic ~ '^[a-z-]+$'),
  -- 정한 것 최대 5줄: [{ id, text, done, todo?: { due, link }, placed? }]
  decisions jsonb not null default '[]'::jsonb check (jsonb_typeof(decisions) = 'array' and jsonb_array_length(decisions) <= 5 and pg_column_size(decisions) <= 8192),
  from_advisor boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index consult_notes_student_idx on public.consult_notes (student_id, met_on desc);
create trigger consult_notes_touch before update on public.consult_notes
  for each row execute function public.touch_updated_at();
alter table public.consult_notes enable row level security;
revoke all on public.consult_notes from anon;
create policy "본인 상담 기록" on public.consult_notes
  for all to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

-- =========================================================
-- 지도교수 제안: 교수가 보관한 카드에 남기고, 그 카드의 학생만 받아들인다
-- =========================================================
create table public.consult_proposals (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.consult_shares (id) on delete cascade,
  advisor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  decisions jsonb not null check (jsonb_typeof(decisions) = 'array' and jsonb_array_length(decisions) between 1 and 5 and pg_column_size(decisions) <= 8192),
  marks jsonb not null default '[]'::jsonb check (jsonb_typeof(marks) = 'array' and jsonb_array_length(marks) <= 20),
  accepted boolean not null default false,
  created_at timestamptz not null default now()
);
create index consult_proposals_share_idx on public.consult_proposals (share_id);
alter table public.consult_proposals enable row level security;
revoke all on public.consult_proposals from anon, authenticated;
grant select, delete on public.consult_proposals to authenticated;
grant insert (share_id, decisions, marks) on public.consult_proposals to authenticated;
grant update (accepted) on public.consult_proposals to authenticated;

-- 보관한 카드(아직 유효)에만 제안을 남긴다
create policy "보관한 카드에 제안하기" on public.consult_proposals
  for insert to authenticated
  with check (
    advisor_id = (select auth.uid())
    and (select public.is_advisor())
    and exists (select 1 from public.consult_shares s where s.id = share_id and (select auth.uid()) = any (s.kept_by) and not s.revoked and s.expires_at > now())
  );
create policy "내가 남긴 제안 보기" on public.consult_proposals
  for select to authenticated
  using (advisor_id = (select auth.uid()));
create policy "내 카드에 온 제안 보기" on public.consult_proposals
  for select to authenticated
  using (exists (select 1 from public.consult_shares s where s.id = share_id and s.student_id = (select auth.uid())));
create policy "내 카드에 온 제안 받아들이기" on public.consult_proposals
  for update to authenticated
  using (exists (select 1 from public.consult_shares s where s.id = share_id and s.student_id = (select auth.uid())))
  with check (exists (select 1 from public.consult_shares s where s.id = share_id and s.student_id = (select auth.uid())));
create policy "제안 지우기" on public.consult_proposals
  for delete to authenticated
  using (advisor_id = (select auth.uid()) or exists (select 1 from public.consult_shares s where s.id = share_id and s.student_id = (select auth.uid())));

-- =========================================================
-- 사용 기록: 상담 연결 이름을 더한다(내용은 담지 않는다. props에는 주제 id·범위 수만)
-- =========================================================
alter table public.usage_events drop constraint usage_events_name_check;
alter table public.usage_events add constraint usage_events_name_check check (name in (
  'screen_view', 'roadmap_create', 'roadmap_edit', 'roadmap_set_representative', 'roadmap_share', 'roadmap_import',
  'draft_create', 'change_check', 'combo_simulate', 'plan_problem_shown', 'portfolio_export', 'community_post', 'search',
  'consult_card_create', 'consult_share_create', 'consult_topic_view', 'consult_note_create'
));

-- 날짜별 상담 카드 생성 수, 공유 수, 주제별 길찾기 사용 수(운영자만)
create or replace function public.admin_consult_daily(p_from date, p_to date)
returns table (day date, name text, topic text, events bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert_staff();
  return query
    select (e.created_at at time zone 'Asia/Seoul')::date, e.name, case when e.name = 'consult_topic_view' then e.props ->> 'topic' end, count(*)
    from public.usage_events e
    where e.name in ('consult_card_create', 'consult_share_create', 'consult_topic_view', 'consult_note_create')
      and e.created_at >= p_from and e.created_at < p_to + 1
    group by 1, 2, 3
    order by 1, 2, 3;
end;
$$;
revoke execute on function public.admin_consult_daily(date, date) from public, anon;
grant execute on function public.admin_consult_daily(date, date) to authenticated;
