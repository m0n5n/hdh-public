-- 도배 제한(팀 기준 2026-12-02). 학생·익명 요청이 짧은 시간에 너무 많이 쓰면 막는다.
--   커뮤니티 글·댓글: 한 사람당 10분에 5개, 24시간에 30개
--   피드백(usage_events의 'feedback'): 한 사람당 24시간에 20개. 로그인하지 않았으면 세션당
--   로드맵 공개: 한 사람당 24시간에 10개. 새로 공개한 것만 세고, 이미 공개한 로드맵을 다시 공개해 고친 것은 세지 않는다
--   상담 공유 링크 만들기: 한 사람당 24시간에 20개
-- 횟수는 따로 남기는 기록(write_limit_events)으로 센다. 글이나 공유를 지워도 횟수는 줄지 않는다.
-- 막히면 SQLSTATE 'PT429'와 문장 '잠시 후 다시 해 주세요'를 낸다. PostgREST는 PTxyz 오류를 HTTP xyz(여기서는 429)로 돌려준다.
-- 앱에서 오는 요청(anon, authenticated 역할)만 센다. 운영 작업(service_role, postgres 직접 연결)은 세지 않는다.
-- 한계: 로그인하지 않은 사람은 세션 id를 브라우저가 정하므로, 세션을 바꾸면 피드백 제한을 피할 수 있다.

create table public.write_limit_events (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('community', 'feedback', 'roadmap_share', 'consult_share')),
  -- 'user:<계정 id>' 또는 'session:<세션 id>'. 두 종류가 섞이지 않게 앞에 표시를 붙인다.
  actor text not null check (char_length(actor) <= 64),
  created_at timestamptz not null default now()
);
create index write_limit_events_actor_idx on public.write_limit_events (kind, actor, created_at);
alter table public.write_limit_events enable row level security;
-- 정책을 두지 않고 권한도 거둔다. 아래 트리거 함수만 읽고 쓴다.
revoke all on table public.write_limit_events from public, anon, authenticated;
revoke all on sequence public.write_limit_events_id_seq from public, anon, authenticated;

-- 트리거 인자(tg_argv[0])로 종류를 받는다. AFTER INSERT라 실제로 새로 들어간 행만 센다.
create function public.enforce_write_limit() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := tg_argv[0];
  v_actor text;
  v_per_day integer;
  v_per_10min integer;
begin
  -- security definer 안에서도 'role' 설정은 요청한 역할(anon, authenticated)을 그대로 보여 준다.
  if coalesce(current_setting('role', true), 'none') not in ('anon', 'authenticated') then
    return null;
  end if;

  case v_kind
    when 'community' then
      v_actor := 'user:' || new.user_id;
      v_per_10min := 5;
      v_per_day := 30;
    when 'feedback' then
      -- 로그인했으면 행의 user_id를 비우고 세션을 바꿔도 계정으로 센다.
      v_actor := coalesce('user:' || (select auth.uid()), 'session:' || new.session_id);
      v_per_day := 20;
    when 'roadmap_share' then
      v_actor := 'user:' || new.owner_id;
      v_per_day := 10;
    when 'consult_share' then
      v_actor := 'user:' || new.student_id;
      v_per_day := 20;
  end case;

  -- 같은 사람의 동시 요청이 함께 통과하지 않도록 한 사람·한 종류씩 차례로 센다.
  perform pg_advisory_xact_lock(hashtextextended('write_limit:' || v_kind || ':' || v_actor, 0));
  delete from public.write_limit_events
  where kind = v_kind and actor = v_actor and created_at <= now() - interval '24 hours';

  if (select count(*) from public.write_limit_events where kind = v_kind and actor = v_actor) >= v_per_day
    or (v_per_10min is not null and (
      select count(*) from public.write_limit_events
      where kind = v_kind and actor = v_actor and created_at > now() - interval '10 minutes'
    ) >= v_per_10min) then
    -- 몇 번 썼는지와 기준값은 알리지 않는다. detail에는 종류만 담는다.
    raise exception '잠시 후 다시 해 주세요' using errcode = 'PT429', detail = v_kind;
  end if;

  insert into public.write_limit_events (kind, actor) values (v_kind, v_actor);
  return null;
end;
$$;
revoke execute on function public.enforce_write_limit() from public, anon, authenticated;

create trigger community_posts_write_limit after insert on public.community_posts
  for each row execute function public.enforce_write_limit('community');
create trigger usage_events_feedback_limit after insert on public.usage_events
  for each row when (new.name = 'feedback') execute function public.enforce_write_limit('feedback');
create trigger shared_roadmaps_share_limit after insert on public.shared_roadmaps
  for each row when (new.origin_type = 'student') execute function public.enforce_write_limit('roadmap_share');
create trigger consult_shares_write_limit after insert on public.consult_shares
  for each row execute function public.enforce_write_limit('consult_share');
