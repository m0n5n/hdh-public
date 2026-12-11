-- 공개본 집계는 호출자별 중복 저장을 막고 기존 합계를 보존한다.
reset role;
begin;

set local hdh_test.counter_roadmap = '70000000-0000-0000-0000-000000000001';
set local hdh_test.counter_other = '70000000-0000-0000-0000-000000000002';
set local hdh_test.counter_hidden = '70000000-0000-0000-0000-000000000003';
set local hdh_test.counter_user = '70000000-0000-0000-0000-000000000004';
set local hdh_test.counter_other_user = '70000000-0000-0000-0000-000000000005';

insert into auth.users (id) values
  (current_setting('hdh_test.counter_user')::uuid),
  (current_setting('hdh_test.counter_other_user')::uuid);
insert into public.shared_roadmaps (id, origin_type, title, program, slots, terms, views, imports, is_hidden) values
  (current_setting('hdh_test.counter_roadmap')::uuid, 'alumni', '이전 집계가 있는 로드맵', 'convergence-1', '{}', '[]', 12, 4, false),
  (current_setting('hdh_test.counter_other')::uuid, 'alumni', '또 다른 공개 로드맵', 'convergence-1', '{}', '[]', 0, 0, false),
  (current_setting('hdh_test.counter_hidden')::uuid, 'alumni', '숨긴 로드맵', 'convergence-1', '{}', '[]', 0, 0, true);

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('hdh_test.counter_user'), true);
do $$
declare
  roadmap_id uuid := current_setting('hdh_test.counter_roadmap')::uuid;
  other_id uuid := current_setting('hdh_test.counter_other')::uuid;
begin
  perform public.count_shared_roadmap(roadmap_id, 'view');
  perform public.count_shared_roadmap(roadmap_id, 'view');
  perform public.count_shared_roadmap(roadmap_id, 'import');
  perform public.count_shared_roadmap(roadmap_id, 'import');
  if not exists (select 1 from public.shared_roadmaps where id = roadmap_id and views = 13 and imports = 5) then
    raise exception 'FAIL: 기존 합계를 보존하고 동작별로 한 번씩 집계해야 함';
  end if;
  perform public.count_shared_roadmap(other_id, 'view');
  if not exists (select 1 from public.shared_roadmaps where id = other_id and views = 1 and imports = 0) then
    raise exception 'FAIL: 다른 공개본은 새로 집계해야 함';
  end if;
  raise notice 'OK: 기존 합계를 보존하고 공개본과 동작별 중복을 제한';

  begin
    perform public.count_shared_roadmap(roadmap_id, null);
    raise exception 'FAIL: 비어 있는 집계 종류를 허용함';
  exception when invalid_parameter_value then null;
  end;
  if has_table_privilege(current_user, 'public.shared_roadmap_count_events', 'SELECT, INSERT, UPDATE, DELETE') then
    raise exception 'FAIL: 로그인 계정이 개별 집계 기록에 직접 접근 가능';
  end if;
  raise notice 'OK: 집계 종류를 검사하고 개별 기록에 대한 직접 접근을 제한';
end;
$$;

select set_config('request.jwt.claim.sub', current_setting('hdh_test.counter_other_user'), true);
do $$
declare
  roadmap_id uuid := current_setting('hdh_test.counter_roadmap')::uuid;
begin
  perform public.count_shared_roadmap(roadmap_id, 'view');
  if not exists (select 1 from public.shared_roadmaps where id = roadmap_id and views = 14 and imports = 5) then
    raise exception 'FAIL: 다른 계정의 조회를 별도로 집계해야 함';
  end if;
  perform public.count_shared_roadmap(current_setting('hdh_test.counter_hidden')::uuid, 'view');
  raise notice 'OK: 다른 로그인 계정의 조회는 별도로 집계';
end;
$$;

select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  begin
    perform public.count_shared_roadmap(current_setting('hdh_test.counter_roadmap')::uuid, 'view');
    raise exception 'FAIL: 사용자 식별자 없이 집계됨';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role anon;
do $$
begin
  if has_function_privilege(current_user, 'public.count_shared_roadmap(uuid,text)', 'EXECUTE')
    or has_table_privilege(current_user, 'public.shared_roadmap_count_events', 'SELECT, INSERT, UPDATE, DELETE') then
    raise exception 'FAIL: 비로그인 계정은 집계 함수와 기록에 접근할 수 없어야 함';
  end if;
  raise notice 'OK: 집계 함수는 로그인 계정에만 허용';
end;
$$;

reset role;
do $$
declare
  hidden_id uuid := current_setting('hdh_test.counter_hidden')::uuid;
  user_id_to_delete uuid := current_setting('hdh_test.counter_user')::uuid;
  roadmap_id_to_delete uuid := current_setting('hdh_test.counter_roadmap')::uuid;
begin
  if not exists (select 1 from public.shared_roadmaps where id = hidden_id and views = 0 and imports = 0)
    or exists (select 1 from public.shared_roadmap_count_events where shared_roadmap_id = hidden_id) then
    raise exception 'FAIL: 숨긴 로드맵의 집계가 기록됨';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.shared_roadmap_count_events'::regclass) then
    raise exception 'FAIL: 집계 기록에 RLS가 적용되지 않음';
  end if;
  raise notice 'OK: 숨긴 공개본은 제외하고 집계 기록에 RLS 적용';

  delete from auth.users where id = user_id_to_delete;
  if exists (select 1 from public.shared_roadmap_count_events where user_id = user_id_to_delete) then
    raise exception 'FAIL: 삭제한 계정의 집계 기록이 남음';
  end if;
  delete from public.shared_roadmaps where id = roadmap_id_to_delete;
  if exists (select 1 from public.shared_roadmap_count_events where shared_roadmap_id = roadmap_id_to_delete) then
    raise exception 'FAIL: 삭제한 로드맵의 집계 기록이 남음';
  end if;
  raise notice 'OK: 계정 또는 공개본 삭제 시 개별 집계 기록 삭제';
end;
$$;

rollback;
