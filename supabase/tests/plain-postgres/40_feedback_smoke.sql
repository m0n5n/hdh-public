-- "도움 됐나요?" 운영자 통계(20261129010000_feedback_stats.sql)를 확인한다. 30_hardening_smoke.sql 다음에 돌린다.
-- 기대 결과: "OK:"로 시작하는 줄만 나오고 "FAIL"이 없어야 한다. "staff feedback status helpful 1 / responses 2 / anon 30"
--
-- 화면 규칙(src/features/feedback/viewModel.ts addFeedback)과 같게, 같은 학생이 같은 날 같은 화면에 다시 답하면 마지막 답만 센다.
-- 로그인 없이 넣은 응답은 누가 몇 번 눌렀는지 알 수 없어 비율에 넣지 않고 건수만 따로 보인다.

reset role;
set role authenticated;
-- 학생 B: 아쉬워요 → 도움 됐어요로 바꿈(마지막 답만 센다)
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
insert into public.usage_events (session_id, name, screen, props) values (gen_random_uuid(), 'feedback', 'status', '{"result":"down","reasons":"hard"}');
insert into public.usage_events (session_id, name, screen, props) values (gen_random_uuid(), 'feedback', 'status', '{"result":"up"}');
-- 학생 A: 아쉬워요를 세 번 눌러도 한 명으로 센다
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.usage_events (session_id, name, screen, props) select gen_random_uuid(), 'feedback', 'status', '{"result":"down"}' from generate_series(1, 3);
-- 로그인 없이 도움 됐어요 30번
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
insert into public.usage_events (session_id, name, screen, props) select gen_random_uuid(), 'feedback', 'status', '{"result":"up"}' from generate_series(1, 30);

reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  perform * from public.admin_feedback_daily(current_date, current_date);
  raise notice 'FAIL: student ran feedback stats';
exception when insufficient_privilege then raise notice 'OK: feedback stats blocked for students'; end $$;
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', false);
select 'staff feedback status' as t, helpful, responses, anon_responses
  from public.admin_feedback_daily(current_date, current_date) where screen = 'status';
do $$ declare r record; begin
  select * into r from public.admin_feedback_daily(current_date, current_date) where screen = 'status';
  if r.helpful = 1 and r.responses = 2 and r.anon_responses = 30 then raise notice 'OK: feedback counts latest signed-in answers, anon apart';
  else raise notice 'FAIL: helpful % responses % anon %', r.helpful, r.responses, r.anon_responses; end if;
end $$;
reset role;
