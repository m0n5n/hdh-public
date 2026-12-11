-- HDH 초기 스키마 (초안, 2026-11-25)
--
-- 원칙
-- 1. 교육과정·졸업요건 규칙의 원본은 저장소의 src/data/curriculum/*.json 이다.
--    curriculum 스키마의 표는 배포할 때 JSON에서 채우는 읽기 전용 사본이다(통계, 관리 화면, 학교 이관용).
--    화면의 계산은 배포에 묶인 JSON으로 브라우저에서 하므로, 당장은 이 사본을 API로 읽지 않는다.
-- 2. 학생 데이터는 public 스키마에 두고 행 수준 보안(RLS)으로 본인 행만 읽고 쓴다.
-- 3. 시연에는 가상 학생 계정만 쓴다(profiles.is_demo). 실제 성적을 받는 것은 학교와 협의한 뒤에 한다.
-- 4. 원격 데이터베이스에 한 번이라도 적용한 뒤에는 이 파일을 고치지 말고 새 마이그레이션 파일을 더한다.
--    (2026-11-26: 아직 어디에도 적용하지 않은 상태에서 plans·plan_items를 roadmaps 하나로 바꿨다. docs/decisions.md)

-- =========================================================
-- 교육과정 사본 (curriculum 스키마)
-- =========================================================
create schema if not exists curriculum;

-- 규칙 데이터를 올린 판. 저장소의 커밋 하나와 짝을 이룬다.
create table curriculum.releases (
  id bigint generated always as identity primary key,
  git_sha text not null unique,
  published_at timestamptz not null default now(),
  note text
);

create table curriculum.courses (
  code text primary key,
  name text not null,
  credits smallint not null check (credits between 1 and 4),
  offered smallint[] not null,
  release_id bigint not null references curriculum.releases (id)
);

-- 교육과정 단위: 트랙, 학과, 부전공, 마이크로디그리
create table curriculum.units (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('track', 'department', 'minor', 'md')),
  affiliation text not null,
  college text,
  keywords text[] not null default '{}',
  release_id bigint not null references curriculum.releases (id)
);

-- 단위의 학번별 판. 새 학년도 교육과정이 나오면 행을 더하고, 기존 학번의 행은 고치지 않는다.
create table curriculum.unit_versions (
  id bigint generated always as identity primary key,
  unit_id text not null references curriculum.units (id) on delete cascade,
  year_from smallint not null,
  year_to smallint,
  operating_years smallint[],
  entry_conditions jsonb not null default '[]'::jsonb,
  release_id bigint not null references curriculum.releases (id),
  unique (unit_id, year_from),
  check (year_to is null or year_to >= year_from)
);

-- 같은 과목도 단위와 학번에 따라 이수구분이 다르므로 이수구분은 여기에 둔다.
create table curriculum.unit_courses (
  unit_version_id bigint not null references curriculum.unit_versions (id) on delete cascade,
  course_code text not null references curriculum.courses (code),
  category text not null check (category in ('전공기초', '전공필수', '전공선택')),
  primary key (unit_version_id, course_code)
);

create table curriculum.prerequisites (
  unit_version_id bigint not null references curriculum.unit_versions (id) on delete cascade,
  course_code text not null references curriculum.courses (code),
  requires_code text not null references curriculum.courses (code),
  primary key (unit_version_id, course_code, requires_code)
);

-- 폐지·이름 변경 과목의 대체 관계
create table curriculum.substitutions (
  from_code text not null references curriculum.courses (code),
  to_code text not null references curriculum.courses (code),
  since smallint not null,
  note text,
  primary key (from_code, to_code)
);

-- 학교 공통(1층)과 이수 과정·더하기(2층) 규칙. JSON 원본을 그대로 담는다.
create table curriculum.requirement_rules (
  id text not null,
  layer text not null check (layer in ('common', 'program', 'addition')),
  year_from smallint not null,
  year_to smallint,
  body jsonb not null,
  release_id bigint not null references curriculum.releases (id),
  primary key (id, year_from)
);

-- 비교과 프로그램과 직무 연결(진로 역산, 역량 추천에 쓴다)
create table curriculum.extracurricular_programs (
  id text primary key,
  name text not null,
  type text not null,
  points integer not null check (points >= 0),
  competency text check (competency in ('창의력', '융합능력', '자기관리 능력', '대인관계 능력', '글로벌 소통능력', '글로벌 시민의식')),
  certification_area text check (certification_area in ('창의', '포용', '글로벌')),
  release_id bigint not null references curriculum.releases (id)
);

create table curriculum.jobs (
  id text primary key,
  name text not null,
  keywords text[] not null default '{}'
);

create table curriculum.job_links (
  job_id text not null references curriculum.jobs (id) on delete cascade,
  target_type text not null check (target_type in ('unit', 'course', 'program')),
  target_id text not null,
  weight numeric(3, 2) not null check (weight between 0 and 1),
  primary key (job_id, target_type, target_id)
);

-- 교육과정 사본은 RLS를 켜고 정책을 두지 않는다 = 서버의 비밀 키로만 쓰고 읽는다.
-- 나중에 화면에서 직접 읽어야 하면 아래 주석을 풀고, Supabase 설정의 노출 스키마(Exposed schemas)에 curriculum을 더한다.
alter table curriculum.releases enable row level security;
alter table curriculum.courses enable row level security;
alter table curriculum.units enable row level security;
alter table curriculum.unit_versions enable row level security;
alter table curriculum.unit_courses enable row level security;
alter table curriculum.prerequisites enable row level security;
alter table curriculum.substitutions enable row level security;
alter table curriculum.requirement_rules enable row level security;
alter table curriculum.extracurricular_programs enable row level security;
alter table curriculum.jobs enable row level security;
alter table curriculum.job_links enable row level security;
-- grant usage on schema curriculum to anon, authenticated;
-- grant select on all tables in schema curriculum to anon, authenticated;
-- create policy "누구나 읽기" on curriculum.courses for select to anon, authenticated using (true);

-- =========================================================
-- 학생 데이터 (public 스키마, 본인만 접근)
-- =========================================================

-- 학생의 기준 정보. 이 값으로 적용할 규칙 묶음이 정해진다.
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  admission_year smallint check (admission_year between 2000 and 2100),
  affiliation text,
  college text,
  program text,                       -- convergence-1, convergence-2, deep
  slots jsonb not null default '{}'::jsonb,       -- {"primary": "track-biz-econ", "secondary": "track-econ-fin"}
  additions jsonb not null default '[]'::jsonb,   -- [{"type": "md", "unit": "md-ai"}]
  completed_terms smallint check (completed_terms between 0 and 12),
  extracurricular_points integer check (extracurricular_points >= 0),
  target_job text,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 이수 내역. 붙여넣기, 직접 입력, 가상 계정, (고도화) 학교 연동 가운데 어디서 왔는지 남긴다.
create table public.student_records (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  term text not null check (term ~ '^\d{4}-[12]$'),
  course_code text not null,
  grade text not null check (grade in ('A+', 'A0', 'B+', 'B0', 'C+', 'C0', 'D+', 'D0', 'F', 'P', 'NP')),
  area text check (area in ('primary', 'secondary', 'minor', 'liberal', 'free')),
  source text not null check (source in ('paste', 'manual', 'demo', 'school_sync')),
  imported_at timestamptz not null default now(),
  unique (user_id, term, course_code)
);
create index student_records_user_idx on public.student_records (user_id);

-- 비교과 내역
create table public.activity_records (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  term text not null check (term ~ '^\d{4}-[12]$'),
  program_name text not null,
  type text,
  points integer not null check (points >= 0),
  competency text,
  source text not null check (source in ('paste', 'manual', 'demo', 'school_sync')),
  imported_at timestamptz not null default now()
);
create index activity_records_user_idx on public.activity_records (user_id);

-- 진로 로드맵. 한 학생이 전공 조합별로 여러 개(최대 10개)를 만들고 그중 하나를 대표로 정한다.
-- 로드맵은 화면에서 통째로 읽고 저장하므로 학기별 계획(terms)은 jsonb 문서 하나로 둔다.
-- 저장 전에 앱이 src/lib/roadmap/schema.ts의 RoadmapSchema로 검사한다. 여기서는 크기와 기본 모양만 막는다.
create table public.roadmaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  target_job text check (char_length(target_job) <= 60),
  program text not null,
  slots jsonb not null check (jsonb_typeof(slots) = 'object' and slots ? 'primary'),
  additions jsonb not null default '[]'::jsonb check (jsonb_typeof(additions) = 'array'),
  terms jsonb not null default '[]'::jsonb check (jsonb_typeof(terms) = 'array' and pg_column_size(terms) <= 65536),
  after_graduation jsonb not null default '[]'::jsonb check (jsonb_typeof(after_graduation) = 'array' and pg_column_size(after_graduation) <= 8192),
  is_representative boolean not null default false,
  origin jsonb not null default '{"type": "self"}'::jsonb,
  rules_git_sha text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index roadmaps_user_idx on public.roadmaps (user_id);
-- 대표 로드맵은 학생마다 하나
create unique index roadmaps_one_representative on public.roadmaps (user_id) where is_representative;

-- 한 학생이 만들 수 있는 로드맵 수(src/lib/roadmap/schema.ts의 MAX_ROADMAPS와 같은 값)
create or replace function public.limit_roadmaps() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.roadmaps where user_id = new.user_id) >= 10 then
    raise exception '로드맵은 10개까지 만들 수 있어요' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger roadmaps_limit before insert on public.roadmaps
  for each row execute function public.limit_roadmaps();

-- 대표 로드맵 바꾸기: 다른 대표를 내리고 이 로드맵을 대표로 올리는 일을 한 번에 한다(호출한 학생의 권한으로 실행).
create or replace function public.set_representative_roadmap(p_roadmap_id uuid) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.roadmaps set is_representative = false where user_id = (select auth.uid()) and is_representative and id <> p_roadmap_id;
  update public.roadmaps set is_representative = true where id = p_roadmap_id and user_id = (select auth.uid());
  if not found then
    raise exception '내 로드맵이 아니에요' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- 오류 신고. 로그인하지 않은 체험 모드에서도 보낼 수 있다.
create table public.error_reports (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  screen text not null,
  message text not null check (char_length(message) <= 2000),
  context jsonb not null default '{}'::jsonb,
  rules_git_sha text,
  status text not null default 'open' check (status in ('open', 'fixed', 'wontfix')),
  created_at timestamptz not null default now()
);

-- ---------- 행 수준 보안 ----------
alter table public.profiles enable row level security;
alter table public.student_records enable row level security;
alter table public.activity_records enable row level security;
alter table public.roadmaps enable row level security;
alter table public.error_reports enable row level security;

create policy "본인 프로필" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 이수 내역" on public.student_records
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 비교과 내역" on public.activity_records
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "본인 로드맵" on public.roadmaps
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 신고는 누구나 보낼 수 있고, 읽기는 본인 것만(전체 조회는 서버의 비밀 키로 한다).
create policy "오류 신고 보내기" on public.error_reports
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

create policy "본인 신고 보기" on public.error_reports
  for select to authenticated
  using (user_id = (select auth.uid()));

-- 수정 시각 자동 갱신
create or replace function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger roadmaps_touch before update on public.roadmaps
  for each row execute function public.touch_updated_at();
