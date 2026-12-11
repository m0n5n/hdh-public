-- 도배 제한(20261202100422_write_limits.sql): 기준을 넘으면 막히고(PT429), 다른 사람은 막히지 않는지 본다.
reset role;
begin;

insert into auth.users (id) values ('80000000-0000-0000-0000-000000000001'), ('80000000-0000-0000-0000-000000000002');
insert into public.profiles (user_id, program, slots) values
  ('80000000-0000-0000-0000-000000000001', 'convergence-1', '{"primary":"track-biz-econ"}'),
  ('80000000-0000-0000-0000-000000000002', 'convergence-1', '{"primary":"track-biz-econ"}');
insert into public.roadmaps (user_id, title, program, slots)
  select '80000000-0000-0000-0000-000000000001', '공개할 로드맵 ' || lpad(g::text, 2, '0'), 'convergence-1', '{"primary":"track-biz-econ"}' from generate_series(1, 10) g;
insert into public.roadmaps (user_id, title, program, slots)
  values ('80000000-0000-0000-0000-000000000002', 'B의 로드맵', 'convergence-1', '{"primary":"track-biz-econ"}');

-- 1. 커뮤니티 글·댓글: 10분에 5개
set local role authenticated;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', true);
do $$
declare
  first_id bigint;
begin
  insert into public.community_posts (combo_key, body) values (public.my_combo_key(), '첫 글') returning id into first_id;
  insert into public.community_posts (combo_key, body) select public.my_combo_key(), '글 ' || g from generate_series(2, 4) g;
  insert into public.community_posts (combo_key, parent_id, body) values (public.my_combo_key(), first_id, '다섯 번째는 댓글');
  begin
    insert into public.community_posts (combo_key, parent_id, body) values (public.my_combo_key(), first_id, '여섯 번째');
    raise exception 'FAIL: 10분 안에 6번째 글·댓글이 저장됨';
  exception when sqlstate 'PT429' then
    if sqlerrm <> '잠시 후 다시 해 주세요' then
      raise exception 'FAIL: 막혔을 때 문장이 다름(%)', sqlerrm;
    end if;
  end;
  -- 앱처럼 내 글 id로 지운다(글쓴이 열은 학생이 읽을 수 없다)
  delete from public.community_posts where id in (select public.my_community_post_ids());
  begin
    insert into public.community_posts (combo_key, body) values (public.my_combo_key(), '지운 뒤 다시');
    raise exception 'FAIL: 글을 지우자 제한이 풀림';
  exception when sqlstate 'PT429' then null;
  end;
  raise notice 'OK: 커뮤니티 글·댓글은 10분에 5개, 6번째는 PT429 "잠시 후 다시 해 주세요", 지워도 횟수는 그대로';
end;
$$;

select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000002', true);
do $$
begin
  insert into public.community_posts (combo_key, body) values (public.my_combo_key(), '다른 학생 글');
  raise notice 'OK: 커뮤니티 제한은 다른 학생을 막지 않음';
end;
$$;

-- 10분이 지나면 다시 쓸 수 있고, 24시간 30개를 넘으면 10분이 지나도 막힌다
reset role;
update public.write_limit_events set created_at = created_at - interval '11 minutes'
where kind = 'community' and actor = 'user:80000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', true);
do $$
begin
  insert into public.community_posts (combo_key, body) values (public.my_combo_key(), '10분 뒤 글');
  raise notice 'OK: 10분이 지나면 다시 쓸 수 있음';
end;
$$;
reset role;
insert into public.write_limit_events (kind, actor, created_at)
  select 'community', 'user:80000000-0000-0000-0000-000000000001', now() - interval '2 hours' from generate_series(1, 24);
set local role authenticated;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', true);
do $$
begin
  begin
    insert into public.community_posts (combo_key, body) values (public.my_combo_key(), '31번째');
    raise exception 'FAIL: 24시간에 31번째 글이 저장됨';
  exception when sqlstate 'PT429' then null;
  end;
  raise notice 'OK: 커뮤니티 글·댓글은 24시간에 30개';
end;
$$;
reset role;
update public.write_limit_events set created_at = created_at - interval '25 hours'
where kind = 'community' and actor = 'user:80000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', true);
do $$
begin
  insert into public.community_posts (combo_key, body) values (public.my_combo_key(), '하루 뒤 글');
  raise notice 'OK: 24시간이 지나면 다시 쓸 수 있음';
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.write_limit_events
      where kind = 'community' and actor = 'user:80000000-0000-0000-0000-000000000001') <> 1 then
    raise exception 'FAIL: 24시간이 지난 기록이 지워지지 않음';
  end if;
  raise notice 'OK: 24시간이 지난 기록은 다음에 쓸 때 지움';
end;
$$;

-- 2. 피드백: 로그인하지 않았으면 세션당 24시간에 20개
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  insert into public.usage_events (session_id, name, screen, props)
    select '80000000-0000-0000-0000-0000000000f1', 'feedback', 'status', '{"result":"up"}' from generate_series(1, 20);
  begin
    insert into public.usage_events (session_id, name, screen, props)
      values ('80000000-0000-0000-0000-0000000000f1', 'feedback', 'status', '{"result":"down"}');
    raise exception 'FAIL: 같은 세션의 21번째 피드백이 저장됨';
  exception when sqlstate 'PT429' then null;
  end;
  insert into public.usage_events (session_id, name, screen)
    select '80000000-0000-0000-0000-0000000000f1', 'screen_view', 'status' from generate_series(1, 30);
  insert into public.usage_events (session_id, name, screen, props)
    values ('80000000-0000-0000-0000-0000000000f2', 'feedback', 'status', '{"result":"up"}');
  raise notice 'OK: 익명 피드백은 세션당 20개, 화면 보기 기록과 다른 세션은 막지 않음';
end;
$$;

-- 로그인했으면 user_id를 비우고 세션을 바꿔도 계정으로 센다
set local role authenticated;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', true);
do $$
begin
  insert into public.usage_events (user_id, session_id, name, screen, props)
    select null, gen_random_uuid(), 'feedback', 'status', '{"result":"up"}' from generate_series(1, 20);
  begin
    insert into public.usage_events (user_id, session_id, name, screen, props)
      values (null, gen_random_uuid(), 'feedback', 'status', '{"result":"up"}');
    raise exception 'FAIL: 로그인 학생이 세션을 바꿔 21번째 피드백을 저장함';
  exception when sqlstate 'PT429' then null;
  end;
  raise notice 'OK: 로그인 학생의 피드백은 세션과 상관없이 계정당 20개';
end;
$$;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000002', true);
do $$
begin
  insert into public.usage_events (session_id, name, screen, props) values (gen_random_uuid(), 'feedback', 'status', '{"result":"up"}');
  raise notice 'OK: 피드백 제한은 다른 학생을 막지 않음';
end;
$$;

-- 3. 로드맵 공개: 24시간에 새로 공개 10개
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', true);
do $$
declare
  r record;
  first_roadmap uuid;
  first_shared uuid;
begin
  for r in select id, title from public.roadmaps order by title loop
    if first_roadmap is null then
      first_roadmap := r.id;
      first_shared := public.share_roadmap(r.id);
    else
      perform public.share_roadmap(r.id);
    end if;
  end loop;
  if public.share_roadmap(first_roadmap) is distinct from first_shared then
    raise exception 'FAIL: 다시 공개했는데 공개본이 바뀜';
  end if;
  perform public.unshare_roadmap(first_shared);
  begin
    perform public.share_roadmap(first_roadmap);
    raise exception 'FAIL: 24시간에 11번째 새 공개가 저장됨';
  exception when sqlstate 'PT429' then null;
  end;
  raise notice 'OK: 로드맵 공개는 24시간에 새로 10개, 다시 공개해 고친 것은 세지 않고 거뒀다 다시 공개하면 셈';
end;
$$;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000002', true);
do $$
begin
  perform public.share_roadmap((select id from public.roadmaps limit 1));
  raise notice 'OK: 로드맵 공개 제한은 다른 학생을 막지 않음';
end;
$$;

-- 4. 상담 공유 링크: 24시간에 20개
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000001', true);
do $$
begin
  insert into public.consult_shares (scopes, snapshot, expires_at)
    select array['credits'], '{}'::jsonb, now() + interval '7 days' from generate_series(1, 20);
  begin
    insert into public.consult_shares (scopes, snapshot, expires_at) values (array['credits'], '{}'::jsonb, now() + interval '7 days');
    raise exception 'FAIL: 24시간에 21번째 상담 공유가 저장됨';
  exception when sqlstate 'PT429' then null;
  end;
  delete from public.consult_shares where student_id = (select auth.uid());
  begin
    insert into public.consult_shares (scopes, snapshot, expires_at) values (array['credits'], '{}'::jsonb, now() + interval '7 days');
    raise exception 'FAIL: 공유를 지우자 제한이 풀림';
  exception when sqlstate 'PT429' then null;
  end;
  raise notice 'OK: 상담 공유 링크는 24시간에 20개, 지워도 횟수는 그대로';
end;
$$;
select set_config('request.jwt.claim.sub', '80000000-0000-0000-0000-000000000002', true);
do $$
begin
  insert into public.consult_shares (scopes, snapshot, expires_at) values (array['credits'], '{}'::jsonb, now() + interval '7 days');
  raise notice 'OK: 상담 공유 제한은 다른 학생을 막지 않음';
end;
$$;

-- 5. 기록 표와 함수에는 학생·익명이 직접 닿지 못한다
do $$
begin
  if has_table_privilege(current_user, 'public.write_limit_events', 'SELECT, INSERT, UPDATE, DELETE')
    or has_function_privilege(current_user, 'public.enforce_write_limit()', 'EXECUTE') then
    raise exception 'FAIL: 로그인 계정이 쓰기 기록이나 제한 함수에 직접 접근 가능';
  end if;
  raise notice 'OK: 로그인 계정은 쓰기 기록과 제한 함수에 직접 접근할 수 없음';
end;
$$;
set local role anon;
do $$
begin
  if has_table_privilege(current_user, 'public.write_limit_events', 'SELECT, INSERT, UPDATE, DELETE')
    or has_function_privilege(current_user, 'public.enforce_write_limit()', 'EXECUTE') then
    raise exception 'FAIL: 비로그인 계정이 쓰기 기록이나 제한 함수에 직접 접근 가능';
  end if;
  raise notice 'OK: 비로그인 계정은 쓰기 기록과 제한 함수에 직접 접근할 수 없음';
end;
$$;

-- 6. 운영 작업(postgres 직접 연결)은 세지 않는다
reset role;
do $$
begin
  insert into public.community_posts (combo_key, user_id, body)
    select 'track-biz-econ', '80000000-0000-0000-0000-000000000002', '운영 작업 ' || g from generate_series(1, 10) g;
  insert into public.consult_shares (student_id, scopes, snapshot, expires_at)
    values ('80000000-0000-0000-0000-000000000001', array['credits'], '{}'::jsonb, now() + interval '7 days');
  if not (select relrowsecurity from pg_class where oid = 'public.write_limit_events'::regclass) then
    raise exception 'FAIL: 쓰기 기록에 RLS가 적용되지 않음';
  end if;
  raise notice 'OK: 운영 작업은 제한하지 않고 쓰기 기록에 RLS 적용';
end;
$$;

rollback;
