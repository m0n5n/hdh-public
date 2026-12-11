-- 보안 보강 (2026-11-28)
--
-- 이 파일은 저장소에만 둔다. 실제 데이터베이스 적용(npx supabase db push)은 사람이 확인한 뒤 한다.
-- 앱이 Supabase에 연결되기 전에 적용해야 한다(회원가입이 열려 있어 연결 뒤에는 누구나 로그인 학생이 될 수 있다).
-- 확인: supabase/tests/plain-postgres/30_hardening_smoke.sql
--
-- 1. 커뮤니티 글쓴이 id 숨기기
--    같은 조합 학생이 community_posts.user_id를 읽을 수 있었다. user_id는 사람마다 고정된 값이라 글 여러 개를 한 사람으로 묶을 수 있고,
--    조합 인원이 몇 명뿐이면 글 내용과 합쳐 누군지 짐작할 수 있다. 열 권한에서 user_id를 빼고, 내 글인지는 함수로만 알려 준다.
-- 2. 오류 신고 크기 제한
--    error_reports는 로그인 없이도 넣을 수 있는데 screen·context·rules_git_sha에 크기 제한이 없었다. 한 건의 크기를 묶는다.
-- 3. 사용 통계에서 로그인 사용자와 익명 세션 나눠 세기
--    로그인 없이 넣는 사용 기록은 session_id를 마음대로 만들 수 있어, 기존 admin_usage_daily의 사용자 수를 얼마든지 부풀릴 수 있었다.
--    users는 로그인 사용자만, anon_sessions는 확인할 수 없는 익명 세션 수로 따로 돌려준다.
--
-- 알려진 한계(이 파일로 막지 않음): 커뮤니티 조합 열쇠(my_combo_key)는 학생이 고칠 수 있는 profiles.slots에서 나온다.
-- 학교 연동 전에는 소속을 확인할 방법이 없어 docs/decisions.md에 한계와 고도화 방안을 적었다.

-- =========================================================
-- 1. 커뮤니티 글쓴이 id 숨기기
-- =========================================================
-- 표 전체 읽기 권한을 거두고 user_id를 뺀 열만 다시 준다. 행 수준 보안 정책(같은 조합만 보기)은 그대로 둔다.
-- 글을 쓰거나 지운 뒤 돌려받을 열(returning, supabase-js의 .select())에 user_id를 넣지 않는다.
revoke select on public.community_posts from anon, authenticated;
grant select (id, combo_key, parent_id, body, is_hidden, created_at) on public.community_posts to anon, authenticated;

-- 내가 쓴 글의 id만 돌려준다(화면의 "내 글" 표시와 지우기 버튼에 쓴다). 남의 글 id나 user_id는 돌려주지 않는다.
create or replace function public.my_community_post_ids() returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.community_posts where user_id = (select auth.uid());
$$;
revoke execute on function public.my_community_post_ids() from public, anon;
grant execute on function public.my_community_post_ids() to authenticated;

-- =========================================================
-- 2. 오류 신고 크기 제한
-- =========================================================
-- 기존 행은 검사하지 않고(not valid) 새로 들어오는 행부터 막는다. message는 이미 2000자 제한이 있다.
alter table public.error_reports
  add constraint error_reports_screen_len check (char_length(screen) <= 40) not valid,
  add constraint error_reports_context_size check (jsonb_typeof(context) = 'object' and pg_column_size(context) <= 4096) not valid,
  add constraint error_reports_sha_len check (rules_git_sha is null or char_length(rules_git_sha) <= 64) not valid;

-- =========================================================
-- 3. 사용 통계: 로그인 사용자와 익명 세션 나눠 세기
-- =========================================================
-- 돌려주는 열이 바뀌므로 지우고 다시 만든다(create or replace로는 반환 열을 바꿀 수 없다). 권한도 다시 준다.
-- events는 익명 기록을 포함한 전체 건수다. 익명 기록이 섞여 있으므로 사용자 수의 근거로는 users를 쓴다.
drop function public.admin_usage_daily(date, date);
create function public.admin_usage_daily(p_from date, p_to date)
returns table (day date, name text, users bigint, anon_sessions bigint, events bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert_staff();
  return query
    select (e.created_at at time zone 'Asia/Seoul')::date, e.name,
           count(distinct e.user_id),
           count(distinct e.session_id) filter (where e.user_id is null),
           count(*)
    from public.usage_events e
    where e.created_at >= p_from and e.created_at < p_to + 1
    group by 1, 2
    order by 1, 2;
end;
$$;
revoke execute on function public.admin_usage_daily(date, date) from public, anon;
grant execute on function public.admin_usage_daily(date, date) to authenticated;
