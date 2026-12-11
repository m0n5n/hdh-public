-- 행 수준 보안 확인. 학생 A의 기록이 학생 B와 로그인하지 않은 사용자에게 보이지 않는지, 잘못된 값이 막히는지 본다.
-- PostgreSQL 16 + 00_auth_stub.sql 환경에서 확인한다(run.sh).
-- 표 권한은 00_auth_stub.sql의 기본 권한(Supabase와 같음)으로 이미 주어져 있다. 막는 일은 RLS가 한다.
insert into auth.users values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
-- 학생 A로 기록 넣기
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.profiles (user_id, admission_year, program, slots) values ('11111111-1111-1111-1111-111111111111', 2024, 'convergence-1', '{"primary":"track-biz-econ"}');
insert into public.student_records (term, course_code, grade, area, source) values ('2024-1', 'EC101', 'A0', 'primary', 'demo');
insert into public.roadmaps (title, program, slots, terms) values ('내 로드맵', 'convergence-1', '{"primary":"track-biz-econ"}', '[{"term": 6, "items": []}]');
select 'A sees records' as t, count(*) from public.student_records;
update public.profiles set target_job = '금융 데이터 분석가';
select 'A updated_at moved' as t, updated_at > now() - interval '1 minute' from public.profiles;
-- 학생 B로 바꿔서 A의 기록이 보이는지
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select 'B sees A records' as t, count(*) from public.student_records;
select 'B sees A roadmaps' as t, count(*) from public.roadmaps;
-- B가 A 이름으로 넣으려 하면 막혀야 한다
do $$ begin
  insert into public.student_records (user_id, term, course_code, grade, source) values ('11111111-1111-1111-1111-111111111111', '2024-1', 'EC201', 'B+', 'manual');
  raise notice 'FAIL: B inserted as A';
exception when others then raise notice 'OK: B blocked (%)', sqlerrm; end $$;
-- 잘못된 값 검사
do $$ begin
  insert into public.student_records (term, course_code, grade, source) values ('2024-3', 'EC201', 'B+', 'manual');
  raise notice 'FAIL: bad term accepted';
exception when others then raise notice 'OK: bad term rejected'; end $$;
-- 로그인하지 않은 사용자: 신고는 가능, 이수 내역은 안 보임
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
insert into public.error_reports (screen, message) values ('status', '숫자가 달라요');
select 'anon sees records' as t, count(*) from public.student_records;
do $$ begin
  perform 1 from curriculum.courses;
  raise notice 'FAIL: anon read curriculum';
exception when others then raise notice 'OK: curriculum hidden from anon'; end $$;
