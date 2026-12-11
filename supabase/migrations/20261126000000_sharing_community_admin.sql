-- 로드맵 공개·가져오기, 트랙 조합별 커뮤니티, 사용 기록, 관리자 통계 (2026-11-26)
--
-- 원칙
-- 1. 공개 로드맵은 원본을 그대로 보여 주지 않고 공개하는 순간의 사본(shared_roadmaps)을 만든다.
--    누가 공개했는지(owner_id)는 다른 학생에게 보이지 않는다(열 권한으로 막는다).
-- 2. 관리자는 학생 한 명 한 명의 기록이 아니라 모아 센 숫자만 본다(admin_* 함수).
-- 3. 사용 기록(usage_events)은 넣기만 할 수 있고, 읽기는 관리자 함수로만 한다.
-- 4. Supabase는 public 스키마의 새 표와 함수에 anon·authenticated 권한을 자동으로 준다.
--    그래서 권한을 좁힐 표와 함수는 만든 뒤 바로 anon·authenticated에서 거둔다(revoke).
--    staff 표는 정책이 없어 RLS로 막히지만, 권한도 함께 거둔다.

-- =========================================================
-- 운영자(센터 담당자)
-- =========================================================
-- 정책을 두지 않는다 = 서버의 비밀 키(대시보드)로만 사람을 넣고 뺀다.
create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'advisor')),
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;

create or replace function public.is_staff() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

-- =========================================================
-- 공개 로드맵
-- =========================================================
create table public.shared_roadmaps (
  id uuid primary key default gen_random_uuid(),
  -- 학생이 공개한 경우에만 채운다. 다른 학생에게는 보이지 않는다.
  owner_id uuid references auth.users (id) on delete cascade,
  source_roadmap_id uuid references public.roadmaps (id) on delete set null,
  origin_type text not null check (origin_type in ('alumni', 'recommended', 'student')),
  origin_label text check (char_length(origin_label) <= 80),
  title text not null check (char_length(title) between 1 and 60),
  target_job text check (char_length(target_job) <= 60),
  admission_year smallint check (admission_year between 2000 and 2100),
  program text not null,
  slots jsonb not null check (jsonb_typeof(slots) = 'object'),
  additions jsonb not null default '[]'::jsonb,
  terms jsonb not null check (jsonb_typeof(terms) = 'array' and pg_column_size(terms) <= 65536),
  after_graduation jsonb not null default '[]'::jsonb,
  keywords text[] not null default '{}',
  -- 선배가 멘토링 프로그램에 참여해 연락을 받을 수 있는지
  mentoring boolean not null default false,
  views integer not null default 0 check (views >= 0),
  imports integer not null default 0 check (imports >= 0),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((origin_type = 'student') = (owner_id is not null))
);
create unique index shared_roadmaps_one_per_source on public.shared_roadmaps (source_roadmap_id) where source_roadmap_id is not null;
create index shared_roadmaps_list_idx on public.shared_roadmaps (imports desc, created_at desc) where not is_hidden;
create index shared_roadmaps_slots_idx on public.shared_roadmaps using gin (slots jsonb_path_ops);
create trigger shared_roadmaps_touch before update on public.shared_roadmaps
  for each row execute function public.touch_updated_at();

alter table public.shared_roadmaps enable row level security;
-- 열 권한: owner_id는 누구에게도 읽기 권한을 주지 않는다.
revoke all on public.shared_roadmaps from anon, authenticated;
grant select (id, source_roadmap_id, origin_type, origin_label, title, target_job, admission_year, program, slots, additions, terms, after_graduation, keywords, mentoring, views, imports, is_hidden, created_at, updated_at)
  on public.shared_roadmaps to authenticated;
-- 졸업 동문·전공 추천 로드맵은 운영자가 직접 올리고 고친다.
grant insert (origin_type, origin_label, title, target_job, admission_year, program, slots, additions, terms, after_graduation, keywords, mentoring),
  update (origin_label, title, target_job, keywords, mentoring, is_hidden, terms, after_graduation),
  delete on public.shared_roadmaps to authenticated;

create policy "공개 로드맵 보기" on public.shared_roadmaps
  for select to authenticated
  using (not is_hidden or (select public.is_staff()));
create policy "운영자가 올리기" on public.shared_roadmaps
  for insert to authenticated
  with check ((select public.is_staff()) and origin_type in ('alumni', 'recommended'));
create policy "운영자가 고치기" on public.shared_roadmaps
  for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));
create policy "운영자가 지우기" on public.shared_roadmaps
  for delete to authenticated
  using ((select public.is_staff()));

-- 학생이 내 로드맵을 익명으로 공개한다. 이미 공개했으면 지금 내용으로 바꾼다.
create or replace function public.share_roadmap(p_roadmap_id uuid, p_label text default '재학생 · 익명')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.roadmaps;
  shared_id uuid;
begin
  select * into r from public.roadmaps where id = p_roadmap_id and user_id = (select auth.uid());
  if not found then
    raise exception '내 로드맵이 아니에요' using errcode = 'insufficient_privilege';
  end if;
  insert into public.shared_roadmaps (owner_id, source_roadmap_id, origin_type, origin_label, title, target_job, admission_year, program, slots, additions, terms, after_graduation)
  select r.user_id, r.id, 'student', left(coalesce(p_label, '재학생 · 익명'), 80), r.title, r.target_job, p.admission_year, r.program, r.slots, r.additions, r.terms, r.after_graduation
  from (select (select admission_year from public.profiles where user_id = r.user_id) as admission_year) p
  on conflict (source_roadmap_id) where source_roadmap_id is not null do update
    set title = excluded.title, target_job = excluded.target_job, program = excluded.program, slots = excluded.slots,
        additions = excluded.additions, terms = excluded.terms, after_graduation = excluded.after_graduation, origin_label = excluded.origin_label
  returning id into shared_id;
  return shared_id;
end;
$$;

-- 공개를 거둔다. 내가 공개한 것만 지울 수 있다.
create or replace function public.unshare_roadmap(p_shared_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shared_roadmaps where id = p_shared_id and owner_id = (select auth.uid());
  if not found then
    raise exception '내가 공개한 로드맵이 아니에요' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- 조회수·가져오기 수 올리기(목록 정렬과 "가져오기 많은 로드맵"에 쓴다)
create or replace function public.count_shared_roadmap(p_shared_id uuid, p_kind text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_kind = 'view' then
    update public.shared_roadmaps set views = views + 1 where id = p_shared_id and not is_hidden;
  elsif p_kind = 'import' then
    update public.shared_roadmaps set imports = imports + 1 where id = p_shared_id and not is_hidden;
  else
    raise exception 'view 또는 import만 셀 수 있어요' using errcode = 'invalid_parameter_value';
  end if;
end;
$$;

revoke execute on function public.share_roadmap(uuid, text), public.unshare_roadmap(uuid), public.count_shared_roadmap(uuid, text) from public, anon;
grant execute on function public.share_roadmap(uuid, text), public.unshare_roadmap(uuid), public.count_shared_roadmap(uuid, text) to authenticated;

-- =========================================================
-- 트랙 조합별 커뮤니티: 같은 제1·제2트랙 조합 학생끼리만 보이는 게시판
-- =========================================================
-- 내 조합 열쇠. 예: "track-biz-econ+track-econ-fin", 단일 전공이면 "dept-convergence-security"
create or replace function public.my_combo_key() returns text
language sql
stable
security definer
set search_path = ''
as $$
  select (slots ->> 'primary') || coalesce('+' || (slots ->> 'secondary'), '')
  from public.profiles where user_id = (select auth.uid());
$$;
revoke execute on function public.my_combo_key() from public, anon;
grant execute on function public.my_combo_key() to authenticated;

create table public.community_posts (
  id bigint generated always as identity primary key,
  combo_key text not null check (combo_key ~ '^[a-z0-9-]+(\+[a-z0-9-]+)?$'),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id bigint references public.community_posts (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index community_posts_feed_idx on public.community_posts (combo_key, created_at desc);
alter table public.community_posts enable row level security;
-- 글쓴이 이름은 보여 주지 않는다. user_id는 무작위 값이고 profiles는 본인만 읽을 수 있어 사람을 알 수 없다.
create policy "같은 조합만 보기" on public.community_posts
  for select to authenticated
  using ((combo_key = (select public.my_combo_key()) and (not is_hidden or user_id = (select auth.uid()))) or (select public.is_staff()));
create policy "내 조합에 쓰기" on public.community_posts
  for insert to authenticated
  with check (user_id = (select auth.uid()) and combo_key = (select public.my_combo_key()));
create policy "내 글 지우기" on public.community_posts
  for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));
create policy "운영자가 숨기기" on public.community_posts
  for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

-- =========================================================
-- 사용 기록: 어떤 기능을 언제 얼마나 쓰는지(센터 요청: 사용 빈도, 사용 시점)
-- =========================================================
create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  session_id uuid not null,
  name text not null check (name in (
    'screen_view', 'roadmap_create', 'roadmap_edit', 'roadmap_set_representative', 'roadmap_share', 'roadmap_import',
    'draft_create', 'change_check', 'combo_simulate', 'plan_problem_shown', 'portfolio_export', 'community_post', 'search'
  )),
  screen text check (char_length(screen) <= 40),
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 2048),
  created_at timestamptz not null default now()
);
-- 시간 순서로 쌓이는 큰 표라 BRIN 색인이 작고 빠르다.
create index usage_events_created_brin on public.usage_events using brin (created_at);
create index usage_events_name_idx on public.usage_events (name, created_at);
alter table public.usage_events enable row level security;
create policy "사용 기록 보내기" on public.usage_events
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));
-- 읽기 정책은 두지 않는다. 운영자도 아래 함수로 모아 센 값만 본다.

-- =========================================================
-- 관리자 통계(운영자만 실행)
-- =========================================================
create or replace function public.admin_assert_staff() returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception '운영자만 볼 수 있어요' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- 날짜별·기능별 사용자 수와 사용 횟수
create or replace function public.admin_usage_daily(p_from date, p_to date)
returns table (day date, name text, users bigint, events bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert_staff();
  return query
    select (e.created_at at time zone 'Asia/Seoul')::date, e.name, count(distinct coalesce(e.user_id::text, e.session_id::text)), count(*)
    from public.usage_events e
    where e.created_at >= p_from and e.created_at < p_to + 1
    group by 1, 2
    order by 1, 2;
end;
$$;

-- 시뮬레이션해 본 조합과 실제로 고른 조합 비교(예: 해 보기는 많이 하는데 실제로는 고르지 않는 조합 찾기)
create or replace function public.admin_combo_trends(p_from date, p_to date)
returns table (primary_unit text, secondary_unit text, simulated_students bigint, chosen_students bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert_staff();
  return query
    with sim as (
      select e.props ->> 'primary' as p, e.props ->> 'secondary' as s, count(distinct e.user_id) as n
      from public.usage_events e
      where e.name = 'combo_simulate' and e.created_at >= p_from and e.created_at < p_to + 1
      group by 1, 2
    ), chosen as (
      select pr.slots ->> 'primary' as p, pr.slots ->> 'secondary' as s, count(*) as n
      from public.profiles pr
      where not pr.is_demo
      group by 1, 2
    )
    select coalesce(sim.p, chosen.p), coalesce(sim.s, chosen.s), coalesce(sim.n, 0), coalesce(chosen.n, 0)
    from sim full join chosen on sim.p = chosen.p and sim.s is not distinct from chosen.s
    order by 3 desc, 4 desc;
end;
$$;

-- 연구·개선용 로드맵 내보내기. 사람을 알아볼 수 있는 값 없이, 학생마다 가명 번호만 붙인다.
create or replace function public.admin_export_roadmaps(p_since date)
returns table (student_key text, admission_year smallint, program text, slots jsonb, additions jsonb, is_representative boolean, term_count integer, item_count integer, created_at timestamptz, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert_staff();
  return query
    select md5(r.user_id::text), p.admission_year, r.program, r.slots, r.additions, r.is_representative,
           jsonb_array_length(r.terms),
           (select coalesce(sum(jsonb_array_length(t -> 'items')), 0)::integer from jsonb_array_elements(r.terms) t),
           r.created_at, r.updated_at
    from public.roadmaps r
    left join public.profiles p on p.user_id = r.user_id
    where r.updated_at >= p_since and not coalesce(p.is_demo, false)
    order by r.updated_at;
end;
$$;

revoke execute on function public.admin_assert_staff() from public, anon, authenticated;
revoke execute on function public.admin_usage_daily(date, date), public.admin_combo_trends(date, date), public.admin_export_roadmaps(date) from public, anon;
grant execute on function public.admin_usage_daily(date, date), public.admin_combo_trends(date, date), public.admin_export_roadmaps(date) to authenticated;
