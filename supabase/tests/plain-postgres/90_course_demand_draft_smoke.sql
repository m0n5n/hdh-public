-- 과목별 계획 인원 함수 초안(docs/db/course-demand.sql)을 시험한다. 마이그레이션이 아니라서 여기서 만들고 끝에 되돌린다(rollback).
-- 과목 코드 DM…, 단위 dm-…, 학부 이름은 모두 이 시험에서만 쓰는 가상 값이다.
reset role;
begin;
\ir ../../../docs/db/course-demand.sql

insert into curriculum.releases (git_sha) values ('course-demand-smoke');
insert into curriculum.courses (code, name, credits, offered, release_id)
  select 'DM00' || g, '가상 과목 ' || g, 3, '{1,2}', (select id from curriculum.releases where git_sha = 'course-demand-smoke') from generate_series(1, 7) g;
insert into curriculum.units (id, name, kind, affiliation, release_id)
  select u, u, 'track', '가상학부', (select id from curriculum.releases where git_sha = 'course-demand-smoke') from unnest(array['dm-req', 'dm-free']) u;
insert into curriculum.unit_versions (unit_id, year_from, release_id)
  select u, 2020, (select id from curriculum.releases where git_sha = 'course-demand-smoke') from unnest(array['dm-req', 'dm-free']) u;
insert into curriculum.unit_courses (unit_version_id, course_code, category)
  select v.id, 'DM00' || g, case v.unit_id when 'dm-req' then '전공필수' else '전공선택' end
  from curriculum.unit_versions v, generate_series(1, 7) g where v.unit_id in ('dm-req', 'dm-free');

insert into auth.users values ('90000000-0000-0000-0000-000000000001'), ('90000000-0000-0000-0000-000000000002'), ('90000000-0000-0000-0000-000000000003');
insert into public.staff (user_id, role) values ('90000000-0000-0000-0000-000000000001', 'admin'), ('90000000-0000-0000-0000-000000000002', 'advisor');

-- 학생 n명: 4학기를 마쳤고(지금 5번째 학기) 다음 학기(6번째)에 과목 하나를 계획했다
create function pg_temp.add_students(n int, aff text, code text, unit text, demo boolean default false, extra jsonb default '{}') returns void language plpgsql as $$
declare u uuid;
begin
  for k in 1..n loop
    u := gen_random_uuid();
    insert into auth.users values (u);
    insert into public.profiles (user_id, admission_year, affiliation, program, slots, completed_terms, is_demo)
      values (u, 2024, aff, 'convergence-1', jsonb_build_object('primary', unit), 4, demo);
    insert into public.roadmaps (user_id, title, program, slots, is_representative, terms)
      values (u, '시험', 'convergence-1', jsonb_build_object('primary', unit), true,
        jsonb_build_array(jsonb_build_object('term', 6, 'items', jsonb_build_array(jsonb_build_object('kind', 'course', 'code', code, 'status', 'planned') || extra))));
  end loop;
end;
$$;
-- 운영자로 불러 "인원/필수(가리면 ?)"로 줄인 값. 줄이 없으면 null
create function pg_temp.seen(aff text, code text) returns text language sql as $$
  select d.planned || '/' || coalesce(d.required_students::text, '?') || case when d.required_masked <> (d.required_students is null) then ' 표시 어긋남' else '' end
  from public.admin_course_demand('2026-2', '2027-1', aff) d where d.course_code = code
$$;
create function pg_temp.expect(label text, got text, want text) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL: % (나온 값 %, 기대 %)', label, coalesce(got, '줄 없음'), coalesce(want, '줄 없음'); end if;
end;
$$;

-- DM001: 10명 중 9명이 필수 → 필수가 아닌 1명이 드러나므로 필수 인원을 가린다
select pg_temp.add_students(9, '가학부', 'DM001', 'dm-req'), pg_temp.add_students(1, '가학부', 'DM001', 'dm-free') \g /dev/null
-- DM002: 4명뿐. 체험 학생은 세지 않는다
select pg_temp.add_students(4, '가학부', 'DM002', 'dm-req'), pg_temp.add_students(3, '가학부', 'DM002', 'dm-req', true) \g /dev/null
-- DM003: 6 + 5 + 3명 → 전체 14에서 6과 5를 빼면 3명이 드러난다
select pg_temp.add_students(6, '가학부', 'DM003', 'dm-free'), pg_temp.add_students(5, '나학부', 'DM003', 'dm-free'), pg_temp.add_students(3, '다학부', 'DM003', 'dm-free') \g /dev/null
-- DM004: 드러날 것이 없으면 그대로 보인다
select pg_temp.add_students(5, '가학부', 'DM004', 'dm-req'), pg_temp.add_students(5, '가학부', 'DM004', 'dm-free'), pg_temp.add_students(7, '나학부', 'DM004', 'dm-req') \g /dev/null
-- DM005: 필수 5 · 6 · 3명(다학부는 필수 아님 6명) → 전체 필수 14에서 5와 6을 빼면 3명이 드러난다
select pg_temp.add_students(5, '가학부', 'DM005', 'dm-req'), pg_temp.add_students(6, '나학부', 'DM005', 'dm-req'), pg_temp.add_students(3, '다학부', 'DM005', 'dm-req'), pg_temp.add_students(6, '다학부', 'DM005', 'dm-free') \g /dev/null
-- DM006: 학부를 적지 않은 2명이 전체에만 들어간다 → 하나뿐인 학부 줄을 가린다
select pg_temp.add_students(8, '가학부', 'DM006', 'dm-free'), pg_temp.add_students(2, null, 'DM006', 'dm-free') \g /dev/null
-- DM007: 필수가 아닌 학생 5 · 6 · 2명(다학부는 필수 7명) → 필수가 아닌 쪽 뺄셈도 막는다
select pg_temp.add_students(5, '가학부', 'DM007', 'dm-free'), pg_temp.add_students(6, '나학부', 'DM007', 'dm-free'), pg_temp.add_students(2, '다학부', 'DM007', 'dm-free'), pg_temp.add_students(7, '다학부', 'DM007', 'dm-req') \g /dev/null
-- 과목표에 없는 글자
select pg_temp.add_students(6, '가학부', '=1+1', 'dm-free') \g /dev/null

set local role authenticated;
select set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true) \g /dev/null
do $$
begin
  perform pg_temp.expect('5명 미만 과목', pg_temp.seen(null, 'DM002'), null);
  perform pg_temp.expect('가릴 것이 없는 전체', pg_temp.seen(null, 'DM004'), '17/12');
  perform pg_temp.expect('가릴 것이 없는 가학부', pg_temp.seen('가학부', 'DM004'), '10/5');
  perform pg_temp.expect('가릴 것이 없는 나학부', pg_temp.seen('나학부', 'DM004'), '7/7');
  raise notice 'OK: 5명 미만과 체험 학생은 빼고, 가릴 것이 없는 값은 그대로 보임';

  perform pg_temp.expect('필수가 아닌 1명(전체)', pg_temp.seen(null, 'DM001'), '10/?');
  perform pg_temp.expect('필수가 아닌 1명(가학부)', pg_temp.seen('가학부', 'DM001'), '10/?');
  raise notice 'OK: 필수가 아닌 학생이 1~4명이면 필수 인원을 가림';

  perform pg_temp.expect('학부 셋 전체', pg_temp.seen(null, 'DM003'), '14/0');
  perform pg_temp.expect('학부 셋 중 가장 큰 줄', pg_temp.seen('가학부', 'DM003'), '6/0');
  perform pg_temp.expect('학부 셋 중 가장 작은 보이는 줄', pg_temp.seen('나학부', 'DM003'), null);
  perform pg_temp.expect('3명뿐인 학부', pg_temp.seen('다학부', 'DM003'), null);
  perform pg_temp.expect('학부를 적지 않은 2명', pg_temp.seen('가학부', 'DM006'), null);
  raise notice 'OK: 전체에서 보이는 학부를 모두 빼도 1~4명이 드러나지 않음';

  perform pg_temp.expect('필수 뺄셈: 가장 작은 칸', pg_temp.seen('가학부', 'DM005'), '5/?');
  perform pg_temp.expect('필수 뺄셈: 남는 칸', pg_temp.seen('나학부', 'DM005'), '6/6');
  perform pg_temp.expect('필수 뺄셈: 3명인 칸', pg_temp.seen('다학부', 'DM005'), '9/?');
  perform pg_temp.expect('필수 아님 뺄셈: 가장 작은 칸', pg_temp.seen('가학부', 'DM007'), '5/?');
  perform pg_temp.expect('필수 아님 뺄셈: 남는 칸', pg_temp.seen('나학부', 'DM007'), '6/0');
  perform pg_temp.expect('필수 아님 뺄셈: 2명인 칸', pg_temp.seen('다학부', 'DM007'), '9/?');
  raise notice 'OK: 필수 인원과 필수가 아닌 인원도 학부끼리 빼서 알아낼 수 없음';

  perform pg_temp.expect('과목표에 없는 글자', pg_temp.seen(null, '=1+1'), null);
  raise notice 'OK: 과목표에 없는 코드는 내보내지 않음';

  begin
    perform * from public.admin_course_demand(null, '2027-1');
    raise exception 'FAIL: 학기가 비었는데 받아들임';
  exception when invalid_parameter_value then raise notice 'OK: 학기 형식 검사';
  end;
end;
$$;

-- 권한: 운영자만. 지도교수 · 학생 · 로그인하지 않은 사람은 안 된다
do $$
declare who text;
begin
  foreach who in array array['90000000-0000-0000-0000-000000000002', '90000000-0000-0000-0000-000000000003', ''] loop
    perform set_config('request.jwt.claim.sub', who, true);
    begin
      perform * from public.admin_course_demand('2026-2', '2027-1');
      raise exception 'FAIL: 운영자가 아닌 계정이 집계를 부름(%)', who;
    exception when insufficient_privilege then null;
    end;
  end loop;
  if has_function_privilege('anon', 'public.admin_course_demand(text,text,text)', 'EXECUTE') then
    raise exception 'FAIL: 익명 역할에 실행 권한이 있음';
  end if;
  raise notice 'OK: 운영자만 부를 수 있음(지도교수 · 학생 · 익명 거부)';
end;
$$;

-- 학생 한 명이 자기 로드맵에 잘못된 모양을 저장해도 집계가 멈추지 않는다
do $$
declare
  bad jsonb;
  before text;
begin
  perform set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true);
  before := pg_temp.seen(null, 'DM004');
  perform set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000003', true);
  insert into public.profiles (admission_year, affiliation, program, slots, completed_terms, user_id)
    values (2024, '가학부', 'convergence-1', '{"primary":"dm-free"}', 4, '90000000-0000-0000-0000-000000000003');
  foreach bad in array array[
    '[{"term":"abc","items":[]}]', '[{"term":6.5,"items":[]}]', '[{"term":99999999999,"items":[]}]', '[{"term":6,"items":{}}]', '[{"term":6,"items":"x"}]',
    '[{"term":6}]', '[1,null,"x",[]]', '[{"term":6,"items":[1,null,"x",[]]}]',
    '[{"term":6,"items":[{"kind":"course","code":{"a":1},"status":[],"retake":"maybe"}]}]',
    '[{"term":6,"items":[{"kind":"course","code":"DM002","status":"planned","retake":"maybe"}]}]']::jsonb[] loop
    perform set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000003', true);
    delete from public.roadmaps;
    insert into public.roadmaps (title, program, slots, is_representative, terms) values ('모양이 다른 로드맵', 'convergence-1', '{"primary":"dm-free"}', true, bad);
    perform set_config('request.jwt.claim.sub', '90000000-0000-0000-0000-000000000001', true);
    begin
      perform pg_temp.expect('다른 학생의 집계', pg_temp.seen(null, 'DM004'), before);
    exception when others then raise exception 'FAIL: 한 학생의 로드맵 % 때문에 집계가 멈추거나 달라짐: %', bad, sqlerrm;
    end;
  end loop;
  raise notice 'OK: 한 학생이 잘못된 모양을 저장해도 집계가 멈추지 않음';
end;
$$;

rollback;
