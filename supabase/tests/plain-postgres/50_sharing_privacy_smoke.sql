-- 10번과 20번의 가상 학생·운영자를 사용한다. 이번 파일의 변경은 롤백한다.
reset role;
begin;

do $$
declare
  post_id bigint;
begin
  insert into public.community_posts (combo_key, user_id, body)
  values ('track-biz-econ', '11111111-1111-1111-1111-111111111111', '같은 조합 공개 글')
  returning id into post_id;
  perform set_config('hdh_test.visible_parent', post_id::text, true);

  insert into public.community_posts (combo_key, user_id, body, is_hidden)
  values ('track-biz-econ', '11111111-1111-1111-1111-111111111111', '같은 조합 숨김 글', true)
  returning id into post_id;
  perform set_config('hdh_test.hidden_parent', post_id::text, true);

  insert into public.community_posts (combo_key, user_id, body)
  values ('dept-convergence-security', '33333333-3333-3333-3333-333333333333', '다른 조합 공개 글')
  returning id into post_id;
  perform set_config('hdh_test.other_parent', post_id::text, true);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
do $$
declare
  parent_key text;
  reply_id bigint;
begin
  insert into public.community_posts (combo_key, parent_id, body)
  values (public.my_combo_key(), current_setting('hdh_test.visible_parent')::bigint, '같은 조합의 댓글')
  returning id into reply_id;
  if not exists (select 1 from public.community_posts where id = reply_id) then
    raise exception 'FAIL: 같은 조합 공개 글의 댓글을 확인할 수 없음';
  end if;

  foreach parent_key in array array['hdh_test.hidden_parent', 'hdh_test.other_parent'] loop
    begin
      insert into public.community_posts (combo_key, parent_id, body)
      values (public.my_combo_key(), current_setting(parent_key)::bigint, '저장할 수 없는 테스트 댓글');
      raise exception 'FAIL: 작성자가 볼 수 없는 부모 글에 댓글을 저장함';
    exception when check_violation then
      null;
    end;
  end loop;
  raise notice 'OK: 같은 조합의 공개 글에만 학생 댓글을 저장';

  if has_column_privilege(current_user, 'public.shared_roadmaps', 'owner_id', 'SELECT')
    or has_column_privilege(current_user, 'public.shared_roadmaps', 'source_roadmap_id', 'SELECT') then
    raise exception 'FAIL: 공개 로드맵의 내부 식별자를 조회할 수 있음';
  end if;
  if not exists (select 1 from public.shared_roadmaps where origin_type = 'student') then
    raise exception 'FAIL: 학생 공개 로드맵을 읽을 수 없음';
  end if;
  raise notice 'OK: 목록 접근은 유지하고 내부 식별자는 제한';
end;
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
do $$
declare
  roadmap_id uuid;
  shared_id uuid;
begin
  select id into strict roadmap_id from public.roadmaps where title = '로드맵 2 수정';
  shared_id := public.share_roadmap(roadmap_id, '테스트 표시 이름');
  if (select origin_label from public.shared_roadmaps where id = shared_id) is distinct from '재학생 · 익명' then
    raise exception 'FAIL: 학생 공개 로드맵에 고정 익명 표시 이름이 없음';
  end if;
  if public.share_roadmap(roadmap_id) is distinct from shared_id then
    raise exception 'FAIL: 다시 공개할 때 공개본 id가 바뀜';
  end if;
  raise notice 'OK: 표시 이름을 익명으로 고정하고 다시 공개할 때 공개본을 유지';
end;
$$;

select set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', true);
do $$
declare
  post_id bigint := current_setting('hdh_test.visible_parent')::bigint;
begin
  update public.community_posts set is_hidden = true where id = post_id;
  if not exists (select 1 from public.community_posts where id = post_id and is_hidden) then
    raise exception 'FAIL: 운영자가 글을 숨길 수 없음';
  end if;
  if has_column_privilege(current_user, 'public.community_posts', 'parent_id', 'UPDATE')
    or has_column_privilege(current_user, 'public.community_posts', 'combo_key', 'UPDATE') then
    raise exception 'FAIL: 쓰기 권한으로 부모 글 연결이나 조합을 바꿀 수 있음';
  end if;
  raise notice 'OK: 운영자 숨김 권한을 유지하고 부모 글과 조합 수정 제한';

  begin
    update public.shared_roadmaps set origin_label = '테스트 표시 이름' where origin_type = 'student';
    raise exception 'FAIL: 학생 공개 로드맵의 고정 익명 표시 이름을 변경함';
  exception when check_violation then
    null;
  end;
  if not exists (
    select 1 from public.shared_roadmaps where origin_type = 'alumni' and origin_label = '졸업 동문(가상)'
  ) then
    raise exception 'FAIL: 졸업 동문 로드맵의 표시 이름을 보존하지 못함';
  end if;
  raise notice 'OK: 학생 공개본의 익명 표시 이름과 동문 표시 이름을 유지';
end;
$$;

rollback;
