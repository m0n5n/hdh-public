-- 로드맵 개수·대표 제한, 공개 로드맵의 익명성, 조합별 커뮤니티, 사용 기록, 관리자 통계 권한을 확인한다.
reset role;
-- 표 권한은 Supabase처럼 기본으로 주어져 있다(00_auth_stub.sql). usage_events는 읽기 권한이 있어도 정책이 없어 읽히지 않아야 한다.
insert into auth.users values ('33333333-3333-3333-3333-333333333333'), ('99999999-9999-9999-9999-999999999999');
insert into public.staff values ('99999999-9999-9999-9999-999999999999', 'admin');

set role authenticated;
-- 학생 A: 로드맵 10개까지
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.roadmaps (title, program, slots) select '로드맵 ' || g, 'convergence-1', '{"primary":"track-biz-econ"}' from generate_series(2, 10) g;
do $$ begin
  insert into public.roadmaps (title, program, slots) values ('11번째', 'convergence-1', '{"primary":"track-biz-econ"}');
  raise notice 'FAIL: 11th roadmap accepted';
exception when check_violation then raise notice 'OK: roadmap limit 10'; end $$;
-- 대표 로드맵은 하나
select public.set_representative_roadmap((select id from public.roadmaps where title = '내 로드맵'));
select public.set_representative_roadmap((select id from public.roadmaps where title = '로드맵 2'));
select 'A representatives' as t, count(*) from public.roadmaps where is_representative;
do $$ begin
  update public.roadmaps set is_representative = true where title = '로드맵 3';
  raise notice 'FAIL: two representatives';
exception when unique_violation then raise notice 'OK: one representative'; end $$;
-- 공개하고, 같은 로드맵을 다시 공개하면 사본을 바꾼다
select public.share_roadmap((select id from public.roadmaps where title = '로드맵 2'));
update public.roadmaps set title = '로드맵 2 수정' where title = '로드맵 2';
select public.share_roadmap((select id from public.roadmaps where title = '로드맵 2 수정'));
select 'shared copies' as t, count(*), max(title) from public.shared_roadmaps;
-- 조합 커뮤니티: A의 조합은 track-biz-econ
insert into public.community_posts (combo_key, body) values (public.my_combo_key(), '계량경제학 과제 같이 해요');

-- 학생 B: A의 로드맵은 안 보이고, 공개 사본은 보이되 누가 올렸는지는 모른다
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
insert into public.profiles (user_id, admission_year, program, slots) values ('22222222-2222-2222-2222-222222222222', 2024, 'convergence-1', '{"primary":"track-biz-econ"}');
select 'B sees A roadmaps' as t, count(*) from public.roadmaps;
select 'B sees shared' as t, count(*) from public.shared_roadmaps;
do $$ begin
  perform owner_id from public.shared_roadmaps;
  raise notice 'FAIL: B read owner_id';
exception when insufficient_privilege then raise notice 'OK: owner_id hidden'; end $$;
do $$ begin
  perform public.unshare_roadmap((select id from public.shared_roadmaps limit 1));
  raise notice 'FAIL: B unshared A roadmap';
exception when insufficient_privilege then raise notice 'OK: B cannot unshare'; end $$;
do $$ begin
  insert into public.shared_roadmaps (origin_type, title, program, slots, terms) values ('alumni', '가짜 선배', 'convergence-1', '{}', '[]');
  raise notice 'FAIL: student uploaded alumni roadmap';
exception when others then raise notice 'OK: only staff upload (%)', sqlstate; end $$;
select public.count_shared_roadmap((select id from public.shared_roadmaps limit 1), 'import');
select 'B sees same-combo posts' as t, count(*) from public.community_posts;

-- 학생 C: 조합이 다르면 글이 안 보이고, 다른 조합에 쓸 수 없다
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
insert into public.profiles (user_id, admission_year, program, slots) values ('33333333-3333-3333-3333-333333333333', 2025, 'deep', '{"primary":"dept-convergence-security"}');
select 'C sees other-combo posts' as t, count(*) from public.community_posts;
do $$ begin
  insert into public.community_posts (combo_key, body) values ('track-biz-econ', '몰래 쓰기');
  raise notice 'FAIL: C posted to other combo';
exception when others then raise notice 'OK: C blocked from other combo'; end $$;
-- 사용 기록: 보낼 수는 있지만 읽을 수 없다
insert into public.usage_events (session_id, name, screen, props) values (gen_random_uuid(), 'combo_simulate', 'compare', '{"primary":"track-biz-econ","secondary":"track-bigdata"}');
select 'C reads events' as t, count(*) from public.usage_events;
do $$ begin
  perform * from public.admin_usage_daily(current_date - 1, current_date);
  raise notice 'FAIL: student ran admin stats';
exception when insufficient_privilege then raise notice 'OK: admin stats blocked'; end $$;

-- 운영자: 모아 센 숫자를 본다
select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', false);
select 'staff usage rows' as t, count(*) from public.admin_usage_daily(current_date - 1, current_date);
select 'staff combo trends' as t, primary_unit, secondary_unit, simulated_students, chosen_students from public.admin_combo_trends(current_date - 1, current_date) where secondary_unit = 'track-bigdata';
select 'staff export rows' as t, count(*), count(distinct student_key) from public.admin_export_roadmaps(current_date - 1);
insert into public.shared_roadmaps (origin_type, origin_label, title, program, slots, terms) values ('alumni', '졸업 동문(가상)', '선배 로드맵', 'convergence-1', '{"primary":"track-biz-econ"}', '[]');
select 'shared after staff upload' as t, count(*) from public.shared_roadmaps;
-- 로그인하지 않은 사용자: 공개 로드맵과 커뮤니티는 안 보이고, 운영자 함수는 실행할 수 없다
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  perform 1 from public.shared_roadmaps;
  raise notice 'FAIL: anon read shared roadmaps';
exception when insufficient_privilege then raise notice 'OK: shared roadmaps need login'; end $$;
select 'anon sees posts' as t, count(*) from public.community_posts;
do $$ begin
  perform public.is_staff();
  raise notice 'FAIL: anon ran is_staff';
exception when insufficient_privilege then raise notice 'OK: anon cannot call staff check'; end $$;
reset role;
