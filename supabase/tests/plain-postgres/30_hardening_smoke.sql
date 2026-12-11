-- 보안 보강(20261128230000_security_hardening.sql)을 확인한다. 20_sharing_smoke.sql 다음에 돌린다.
-- 기대 결과: "OK:"로 시작하는 줄만 나오고 "FAIL"이나 ERROR가 없어야 한다.
--           "B sees same-combo posts (hardening) 1", "staff screen_view users 1 / anon sessions 50 / events 51"

-- [1] 커뮤니티 글쓴이 id 숨기기
-- user_id는 사람마다 고정된 값이라, 같은 조합 학생이 읽을 수 있으면 글 여러 개를 한 사람으로 묶을 수 있다.
-- 조합 인원이 몇 명뿐이면 글 내용과 합쳐 누군지 짐작할 수 있다.
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select 'B sees same-combo posts (hardening)' as t, count(*) from public.community_posts;
do $$ begin
  perform user_id from public.community_posts;
  raise notice 'FAIL: B read post author ids';
exception when insufficient_privilege then raise notice 'OK: post author ids hidden'; end $$;
do $$ begin
  perform 1 from public.community_posts where user_id is not null;
  raise notice 'FAIL: B filtered posts by author id';
exception when insufficient_privilege then raise notice 'OK: cannot filter posts by author id'; end $$;
-- 내 글인지는 my_community_post_ids()로만 안다(남의 글 id는 돌려주지 않는다)
insert into public.community_posts (combo_key, body) values (public.my_combo_key(), '보안개론 시험 범위 아는 분');
do $$ declare mine int; total int; begin
  select count(*) into mine from public.my_community_post_ids();
  select count(*) into total from public.community_posts;
  if mine = 1 and total = 2 then raise notice 'OK: my post ids are only mine';
  else raise notice 'FAIL: my post ids % of %', mine, total; end if;
end $$;
-- 내 글 지우기는 그대로 된다
do $$ declare n int; begin
  delete from public.community_posts where id in (select public.my_community_post_ids());
  get diagnostics n = row_count;
  if n = 1 then raise notice 'OK: delete own post'; else raise notice 'FAIL: deleted % own posts', n; end if;
end $$;

-- [2] 오류 신고 크기 제한(로그인 없이도 보낼 수 있으므로 한 건의 크기를 묶는다)
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  insert into public.error_reports (screen, message) values (repeat('x', 41), '화면 이름이 너무 김');
  raise notice 'FAIL: long screen accepted';
exception when check_violation then raise notice 'OK: report screen length limited'; end $$;
do $$ begin
  insert into public.error_reports (screen, message, context)
    values ('status', '첨부가 너무 큼', jsonb_build_object('blob', (select string_agg(md5(g::text), '') from generate_series(1, 300) g)));
  raise notice 'FAIL: big report context accepted';
exception when check_violation then raise notice 'OK: report context size limited'; end $$;
do $$ begin
  insert into public.error_reports (screen, message, context) values ('status', '숫자가 달라요', '{"term":"2026-2"}');
  raise notice 'OK: normal report accepted';
exception when others then raise notice 'FAIL: normal report rejected (%)', sqlerrm; end $$;

-- [3] 사용 통계: 로그인 없는 기록은 session_id를 마음대로 만들 수 있어 사용자 수를 부풀릴 수 있다.
-- 운영자 통계에서 로그인 사용자 수(users)와 확인할 수 없는 익명 세션 수(anon_sessions)를 나눠 센다.
insert into public.usage_events (session_id, name, screen)
  select gen_random_uuid(), 'screen_view', 'hardening' from generate_series(1, 50);
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
insert into public.usage_events (session_id, name, screen) values (gen_random_uuid(), 'screen_view', 'hardening');
do $$ begin
  perform * from public.admin_usage_daily(current_date, current_date);
  raise notice 'FAIL: student ran admin stats (hardening)';
exception when insufficient_privilege then raise notice 'OK: admin stats still blocked'; end $$;
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', false);
select 'staff screen_view' as t, users, anon_sessions, events
  from public.admin_usage_daily(current_date, current_date) where name = 'screen_view';
do $$ declare r record; begin
  select * into r from public.admin_usage_daily(current_date, current_date) where name = 'screen_view';
  if r.users = 1 and r.anon_sessions = 50 and r.events = 51 then raise notice 'OK: signed-in users counted apart from anon sessions';
  else raise notice 'FAIL: users % anon_sessions % events %', r.users, r.anon_sessions, r.events; end if;
end $$;
reset role;
