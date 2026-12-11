-- 공개 로드맵의 조회·가져오기는 로그인 계정별로 한 번씩 센다.
-- 기존 합계는 보존한다. 이전 호출의 계정별 기록은 없다.
create table public.shared_roadmap_count_events (
  shared_roadmap_id uuid not null references public.shared_roadmaps (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('view', 'import')),
  primary key (shared_roadmap_id, user_id, kind)
);
create index shared_roadmap_count_events_user_idx on public.shared_roadmap_count_events (user_id);

-- 개별 집계 기록은 내부 함수에서만 작성한다.
alter table public.shared_roadmap_count_events enable row level security;
revoke all on table public.shared_roadmap_count_events from public, anon, authenticated;

create or replace function public.count_shared_roadmap(p_shared_id uuid, p_kind text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception '로그인한 계정만 집계할 수 있어요' using errcode = 'insufficient_privilege';
  end if;
  if p_kind is null or p_kind not in ('view', 'import') then
    raise exception 'view 또는 import만 셀 수 있어요' using errcode = 'invalid_parameter_value';
  end if;

  -- 공개본의 숨김·삭제와 집계가 경합해도 기록과 합계가 같이 반영되도록 잠근다.
  insert into public.shared_roadmap_count_events (shared_roadmap_id, user_id, kind)
  select id, caller_id, p_kind
  from public.shared_roadmaps
  where id = p_shared_id and not is_hidden
  for no key update
  on conflict (shared_roadmap_id, user_id, kind) do nothing;

  if found then
    update public.shared_roadmaps
    set views = views + case when p_kind = 'view' then 1 else 0 end,
        imports = imports + case when p_kind = 'import' then 1 else 0 end
    where id = p_shared_id;
  end if;
end;
$$;

revoke execute on function public.count_shared_roadmap(uuid, text) from public, anon;
grant execute on function public.count_shared_roadmap(uuid, text) to authenticated;
