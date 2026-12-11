-- "도움 됐나요?"(M-4): 화면 아래 도움 됐어요 / 아쉬워요 응답을 사용 기록(usage_events)에 담는다.
-- 이 파일은 저장소에만 둔다(원격 데이터베이스에 적용하지 않음 · npx supabase db push는 사람이 한다).
--
-- 1. 새 표는 만들지 않는다. usage_events(20261126000000)의 열(screen, props)로 충분하다.
--    name = 'feedback', screen = 화면 id, props = { result: 'up' | 'down', reasons?: 'wrong,hard,missing' 중 고른 것, memo?: 학생이 쓴 짧은 메모(200자 이하) }
--    props는 표의 검사(객체, 2KB 이하)를 그대로 받는다. 학생 id·이름은 담지 않는다(user_id는 기본값 auth.uid()).
-- 2. 이름 검사에 'feedback'을 더한다(앞 마이그레이션의 이름은 그대로 둔다).
-- 3. 운영자는 날짜별·화면별 도움 됐어요 비율만 모아 본다(메모 내용은 이 함수가 돌려주지 않는다).

alter table public.usage_events drop constraint usage_events_name_check;
alter table public.usage_events add constraint usage_events_name_check check (name in (
  'screen_view', 'roadmap_create', 'roadmap_edit', 'roadmap_set_representative', 'roadmap_share', 'roadmap_import',
  'draft_create', 'change_check', 'combo_simulate', 'plan_problem_shown', 'portfolio_export', 'community_post', 'search',
  'consult_card_create', 'consult_share_create', 'consult_topic_view', 'consult_note_create',
  'feedback'
));

-- feedback은 결과가 꼭 있어야 한다(다른 이름에는 영향 없음)
alter table public.usage_events add constraint usage_events_feedback_check check (
  name <> 'feedback' or (props->>'result' in ('up', 'down') and coalesce(char_length(props->>'memo'), 0) <= 200)
);

-- 날짜별·화면별 도움 됐어요 수와 응답 수(운영자만)
create or replace function public.admin_feedback_daily(p_from date, p_to date)
returns table (day date, screen text, helpful bigint, responses bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.admin_assert_staff();
  return query
    select (e.created_at at time zone 'Asia/Seoul')::date, e.screen,
           count(*) filter (where e.props->>'result' = 'up'), count(*)
    from public.usage_events e
    where e.name = 'feedback' and e.created_at >= p_from and e.created_at < p_to + 1
    group by 1, 2
    order by 1, 2;
end;
$$;
revoke execute on function public.admin_feedback_daily(date, date) from public, anon;
grant execute on function public.admin_feedback_daily(date, date) to authenticated;
