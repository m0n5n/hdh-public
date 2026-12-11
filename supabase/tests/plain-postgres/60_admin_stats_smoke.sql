-- 가상 계정과 기록으로 운영자 집계 함수의 권한과 반환 열을 확인한다.
reset role;
begin;

insert into public.usage_events (user_id, session_id, name, screen, props, created_at)
values
  ('11111111-1111-1111-1111-111111111111', gen_random_uuid(), 'screen_view', 'status', '{}', '2025-01-15 03:00+00'),
  ('11111111-1111-1111-1111-111111111111', gen_random_uuid(), 'combo_simulate', 'compare', '{"primary":"track-biz-econ","secondary":"track-bigdata"}', '2025-01-15 03:00+00'),
  ('11111111-1111-1111-1111-111111111111', gen_random_uuid(), 'consult_topic_view', 'consult', '{"topic":"track-change"}', '2025-01-15 03:00+00'),
  ('11111111-1111-1111-1111-111111111111', gen_random_uuid(), 'feedback', 'status', '{"result":"up"}', '2025-01-15 03:00+00');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
do $$
declare
  fn text;
begin
  foreach fn in array array['admin_usage_daily', 'admin_combo_trends', 'admin_consult_daily', 'admin_feedback_daily'] loop
    if has_function_privilege('anon', format('public.%I(date,date)', fn), 'EXECUTE') then
      raise exception 'FAIL: 익명 사용자가 %를 실행할 수 있음', fn;
    end if;
    begin
      execute format('select * from public.%I($1, $1)', fn) using date '2025-01-15';
      raise exception 'FAIL: 일반 학생이 %를 실행함', fn;
    exception when insufficient_privilege then
      null;
    end;
  end loop;
  raise notice 'OK: 익명 사용자와 일반 학생의 운영자 통계 접근 제한';
end;
$$;

select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', true);
do $$
declare
  result record;
  stats_day date := date '2025-01-15';
begin
  for result in
    select * from (values
      ('admin_usage_daily',
        (select to_jsonb(s) from public.admin_usage_daily(stats_day, stats_day) s where s.name = 'screen_view'),
        array['day', 'name', 'users', 'anon_sessions', 'events']),
      ('admin_combo_trends',
        (select to_jsonb(s) from public.admin_combo_trends(stats_day, stats_day) s where s.primary_unit = 'track-biz-econ' and s.secondary_unit = 'track-bigdata'),
        array['primary_unit', 'secondary_unit', 'simulated_students', 'chosen_students']),
      ('admin_consult_daily',
        (select to_jsonb(s) from public.admin_consult_daily(stats_day, stats_day) s where s.name = 'consult_topic_view'),
        array['day', 'name', 'topic', 'events']),
      ('admin_feedback_daily',
        (select to_jsonb(s) from public.admin_feedback_daily(stats_day, stats_day) s where s.screen = 'status'),
        array['day', 'screen', 'helpful', 'responses', 'anon_responses'])
    ) as summaries(fn, payload, allowed_keys)
  loop
    if result.payload is null
      or not (result.payload ?& result.allowed_keys)
      or result.payload - result.allowed_keys <> '{}'::jsonb then
      raise exception 'FAIL: %의 집계 반환 열이 예상과 다름', result.fn;
    end if;
  end loop;
  raise notice 'OK: 운영자 통계는 예상한 집계 열만 반환';
end;
$$;

rollback;
