-- "도움 됐나요?" 운영자 통계 바로 세기 (2026-11-29)
--
-- 이 파일은 저장소에만 둔다. 실제 데이터베이스 적용(npx supabase db push)은 사람이 확인한 뒤 한다.
-- 확인: supabase/tests/plain-postgres/40_feedback_smoke.sql
--
-- 기존 admin_feedback_daily(20261128000000_feedback.sql)는 feedback 기록을 모두 더했다.
-- 1. 로그인 없이 넣는 기록은 누가 몇 번 눌렀는지 알 수 없어, 같은 화면에 도움 됐어요를 수십 번 넣으면 비율이 그대로 바뀌었다.
-- 2. 로그인 학생도 같은 날 같은 화면에 여러 번 답하면 모두 따로 셌다. 화면(src/features/feedback/viewModel.ts addFeedback)은
--    같은 학생·같은 날·같은 화면이면 앞 답을 바꾸므로 운영자 통계와 학생 화면의 뜻이 달랐다.
-- 그래서 helpful·responses는 로그인 학생마다 그날 그 화면의 마지막 답 하나만 세고, 익명 기록은 anon_responses 건수로만 따로 돌려준다.

-- 돌려주는 열이 바뀌므로 지우고 다시 만든다(create or replace로는 반환 열을 바꿀 수 없다). 권한도 다시 준다.
drop function public.admin_feedback_daily(date, date);
create function public.admin_feedback_daily(p_from date, p_to date)
returns table (day date, screen text, helpful bigint, responses bigint, anon_responses bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert_staff();
  return query
    with ev as (
      select e.id as eid, (e.created_at at time zone 'Asia/Seoul')::date as d, e.screen as s, e.user_id as u,
             e.props ->> 'result' as r, e.created_at as t
      from public.usage_events e
      where e.name = 'feedback' and e.created_at >= p_from and e.created_at < p_to + 1
    ), latest as (
      -- 로그인 학생마다 그날 그 화면의 마지막 답
      select distinct on (ev.d, ev.s, ev.u) ev.d, ev.s, ev.r
      from ev
      where ev.u is not null
      order by ev.d, ev.s, ev.u, ev.t desc, ev.eid desc
    ), signed as (
      select latest.d, latest.s, count(*) filter (where latest.r = 'up') as up, count(*) as n
      from latest
      group by 1, 2
    ), anon as (
      select ev.d, ev.s, count(*) as n
      from ev
      where ev.u is null
      group by 1, 2
    )
    select coalesce(signed.d, anon.d), coalesce(signed.s, anon.s), coalesce(signed.up, 0), coalesce(signed.n, 0), coalesce(anon.n, 0)
    from signed
    full join anon on signed.d = anon.d and signed.s is not distinct from anon.s
    order by 1, 2;
end;
$$;
revoke execute on function public.admin_feedback_daily(date, date) from public, anon;
grant execute on function public.admin_feedback_daily(date, date) to authenticated;
