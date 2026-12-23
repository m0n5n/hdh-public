-- 과목별 계획 인원 집계 함수(초안, AL-4). 적용하지 않았다.
--   * supabase/migrations에 넣지 않는다. 실제 데이터베이스에서 실행해 보지 않았다.
--   * AJB-Secure(보안 검토) 통과 전에는 적용하지 않는다. 설명과 검토할 점은 docs/db/course-demand.md.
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
  perform public.admin_assert_staff();   -- 운영자가 아니면 여기서 멈춘다

  if p_now !~ '^\d{4}-[12]$' or p_term !~ '^\d{4}-[12]$' then
    raise exception '학기는 2027-1처럼 적어요' using errcode = 'invalid_parameter_value';
  end if;
  v_offset := (split_part(p_term, '-', 1)::integer * 2 + split_part(p_term, '-', 2)::integer)
            - (split_part(p_now, '-', 1)::integer * 2 + split_part(p_now, '-', 2)::integer);

  return query
  with picked as (
    -- 학생마다 과목당 한 줄(distinct): 같은 과목을 두 번 넣어도 한 명
    select distinct r.user_id, p.affiliation, p.admission_year, r.slots, i ->> 'code' as code
    from public.roadmaps r
    join public.profiles p on p.user_id = r.user_id
    cross join lateral jsonb_array_elements(r.terms) t
    cross join lateral jsonb_array_elements(t -> 'items') i
    where r.is_representative
      and not p.is_demo
      and (t ->> 'term')::integer = p.completed_terms + 1 + v_offset
      and i ->> 'kind' = 'course'
      and i ->> 'status' in ('planned', 'enrolled')
      -- 이미 통과한 과목은 뺀다(재수강 표시는 센다)
      and (coalesce((i ->> 'retake')::boolean, false) or not exists (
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
  ), chosen as (
    select x.code, x.n, x.req, x.n as all_n, x.req as all_req from totals x where p_affiliation is null
    union all
    select g.code, g.n, g.req, x.n, x.req from by_group g join totals x on x.code = g.code where g.affiliation = p_affiliation
  )
  select c.code, c.n,
         case when c.req between 1 and c_min - 1 or c.all_req - c.req between 1 and c_min - 1 then null else c.req end,
         c.req between 1 and c_min - 1 or c.all_req - c.req between 1 and c_min - 1
  from chosen c
  where c.n >= c_min                                   -- 5명 미만인 과목은 줄 자체를 내보내지 않는다
    and not (c.all_n - c.n between 1 and c_min - 1)    -- 전체에서 이 학부를 빼면 5명 미만이 드러나는 줄도 내보내지 않는다
  order by c.n desc, c.code;
end;
$$;

revoke execute on function public.admin_course_demand(text, text, text) from public, anon;
grant execute on function public.admin_course_demand(text, text, text) to authenticated;   -- 안에서 운영자인지 다시 확인한다
