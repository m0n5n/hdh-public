-- 과목별 계획 인원 집계 함수(초안, AL-4). 적용하지 않았다.
--   * supabase/migrations에 넣지 않는다. 적용할 때는 `npx supabase migration new course_demand`로 새 파일을 만들어 옮긴다.
--   * 보안 검토(2026-12-24)에서 고친 점과 적용 전에 정할 것은 docs/db/course-demand.md.
--   * 임시 PostgreSQL 16에서 시험한다: supabase/tests/plain-postgres/90_course_demand_draft_smoke.sql(적용하지 않고 되돌린다).
--   * 로드맵에 넣은 계획을 센 값이다. 수강 인원을 예측하지 않는다.
create or replace function public.admin_course_demand(
  p_now text,                       -- 지금 학기(대표 로드맵의 "다닌 학기 + 1"번째 학기), 예: '2026-2'
  p_term text,                      -- 셀 학기, 예: '2027-1'
  p_affiliation text default null   -- 학부(과). null이면 전체
)
returns table (course_code text, planned integer, required_students integer, required_masked boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_min constant integer := 5;      -- 이보다 적으면 내보내지 않는다. 부르는 쪽이 바꿀 수 없게 인자로 두지 않는다
  v_offset integer;
begin
  -- 운영자(admin)만. admin_assert_staff()는 지도교수(advisor)도 통과시키므로 쓰지 않는다
  if not exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.role = 'admin') then
    raise exception '운영자만 볼 수 있어요' using errcode = 'insufficient_privilege';
  end if;

  if coalesce(p_now, '') !~ '^\d{4}-[12]$' or coalesce(p_term, '') !~ '^\d{4}-[12]$' then
    raise exception '학기는 2027-1처럼 적어요' using errcode = 'invalid_parameter_value';
  end if;
  v_offset := (split_part(p_term, '-', 1)::integer * 2 + split_part(p_term, '-', 2)::integer)
            - (split_part(p_now, '-', 1)::integer * 2 + split_part(p_now, '-', 2)::integer);

  return query
  with picked as (
    -- 학생마다 과목당 한 줄(distinct): 같은 과목을 두 번 넣어도 한 명
    -- terms는 학생이 직접 저장하는 값이라 모양을 믿지 않는다. 형 변환(::integer, ::boolean)을 하면 한 명의 잘못된 값에 집계 전체가 멈춘다
    select distinct r.user_id, p.affiliation, p.admission_year, r.slots, i ->> 'code' as code
    from public.roadmaps r
    join public.profiles p on p.user_id = r.user_id
    cross join lateral jsonb_array_elements(r.terms) t
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(t -> 'items') = 'array' then t -> 'items' else '[]'::jsonb end) i
    join curriculum.courses known on known.code = i ->> 'code'   -- 과목표에 있는 코드만(학생이 적은 글자가 표와 CSV로 나가지 않게)
    where r.is_representative
      and not p.is_demo
      and t ->> 'term' = (p.completed_terms + 1 + v_offset)::text
      and i ->> 'kind' = 'course'
      and i ->> 'status' in ('planned', 'enrolled')
      -- 이미 통과한 과목은 뺀다(재수강 표시는 센다)
      and (coalesce(i -> 'retake' = 'true'::jsonb, false) or not exists (
        select 1 from public.student_records s
        where s.user_id = r.user_id and s.course_code = i ->> 'code' and s.grade not in ('F', 'NP')))
  ), marked as (
    select k.*, exists (
      select 1
      from jsonb_each_text(k.slots) slot
      join curriculum.unit_versions v on v.unit_id = slot.value
        and k.admission_year >= v.year_from and (v.year_to is null or k.admission_year <= v.year_to)
      join curriculum.unit_courses c on c.unit_version_id = v.id
      where c.course_code = k.code and c.category = '전공필수') as is_required
    from picked k
  ), by_group as (
    select m.code, m.affiliation, count(*)::integer as n, (count(*) filter (where m.is_required))::integer as req
    from marked m group by m.code, m.affiliation
  ), totals as (
    select g.code, sum(g.n)::integer as n, sum(g.req)::integer as req from by_group g group by g.code
  ),
  -- 학부별 줄은 어느 학부를 묻든 모든 학부를 함께 보고 가린다(lib/demand의 guardGroups와 같은 방법).
  -- 전체에서 보이는 학부를 모두 빼서 1~4명이 남으면, 보이는 값 가운데 가장 작은 것도 가려 5명 이상이 남게 한다.
  -- 1) 계획 인원: 5명 이상인 줄 → 뺄셈으로 드러나면 가장 작은 줄도 뺀다
  rows_all as (
    select g.code, g.affiliation, g.n, g.req, x.n as all_n, x.req as all_req,
           x.n - sum(g.n) over (partition by g.code) as rest,
           row_number() over (partition by g.code order by g.n, g.affiliation) as rk
    from by_group g join totals x on x.code = g.code
    where g.n >= c_min and g.affiliation is not null
  ), cells as (
    -- 필수 인원은 필수 쪽과 필수가 아닌 쪽(n - req) 둘 다 0명이거나 5명 이상일 때만 보인다
    select a.*, not (a.req between 1 and c_min - 1 or a.n - a.req between 1 and c_min - 1) as ok
    from rows_all a where not (a.rest between 1 and c_min - 1 and a.rk = 1)
  ),
  -- 2) 필수 인원의 뺄셈
  req_rest as (
    select c.*, c.all_req - coalesce(sum(c.req) filter (where c.ok) over (partition by c.code), 0) as rest_req,
           row_number() over (partition by c.code, c.ok and c.req > 0 order by c.req, c.affiliation) as rk_req
    from cells c
  ), cells_req as (
    select q.code, q.affiliation, q.n, q.req, q.all_n, q.all_req,
           q.ok and not (q.rest_req between 1 and c_min - 1 and q.req > 0 and q.rk_req = 1) as ok
    from req_rest q
  ),
  -- 3) 필수가 아닌 인원의 뺄셈
  free_rest as (
    select c.*, (c.all_n - c.all_req) - coalesce(sum(c.n - c.req) filter (where c.ok) over (partition by c.code), 0) as rest_free,
           row_number() over (partition by c.code, c.ok and c.n > c.req order by c.n - c.req, c.affiliation) as rk_free
    from cells_req c
  ), chosen as (
    select x.code, x.n, x.req, not (x.req between 1 and c_min - 1 or x.n - x.req between 1 and c_min - 1) as ok
    from totals x where p_affiliation is null and x.n >= c_min
    union all
    select f.code, f.n, f.req, f.ok and not (f.rest_free between 1 and c_min - 1 and f.n > f.req and f.rk_free = 1)
    from free_rest f where f.affiliation = p_affiliation
  )
  select c.code, c.n, case when c.ok then c.req end, not c.ok
  from chosen c
  order by c.n desc, c.code;
end;
$$;

revoke execute on function public.admin_course_demand(text, text, text) from public, anon;
grant execute on function public.admin_course_demand(text, text, text) to authenticated;   -- 안에서 운영자인지 다시 확인한다
