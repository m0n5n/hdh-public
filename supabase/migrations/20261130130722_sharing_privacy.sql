-- 커뮤니티 댓글은 작성자에게 보이는 같은 조합의 글에 연결한다.
-- 호출자 권한으로 부모 글을 조회해 기존 SELECT 정책을 적용한다.
create function public.validate_community_parent() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.community_posts as parent
    where parent.id = new.parent_id and parent.combo_key = new.combo_key
  ) then
    raise exception '같은 조합에서 볼 수 있는 글에만 댓글을 쓸 수 있어요' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.validate_community_parent() from public, anon, authenticated;

create trigger community_posts_validate_parent
  before insert or update of parent_id, combo_key on public.community_posts
  for each row execute function public.validate_community_parent();

-- 운영자 정책에서 허용하는 숨김 변경에 필요한 열만 수정할 수 있게 한다.
revoke update on table public.community_posts from anon, authenticated;
grant update (is_hidden) on table public.community_posts to authenticated;

-- 기존 글은 보존하고 다른 조합에 잘못 연결된 부모 글만 분리한다.
update public.community_posts as reply
set parent_id = null
from public.community_posts as parent
where reply.parent_id = parent.id and reply.combo_key <> parent.combo_key;

-- 공개 목록에는 공개본의 id를 사용한다. 원본 id는 내부 갱신에만 쓴다.
revoke select (source_roadmap_id) on table public.shared_roadmaps from anon, authenticated;

-- p_label 매개변수는 기존 호출 형식에 맞춰 두고 학생 공개본에는 고정 문구를 쓴다.
create or replace function public.share_roadmap(p_roadmap_id uuid, p_label text default '재학생 · 익명')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.roadmaps;
  shared_id uuid;
begin
  select * into r from public.roadmaps where id = p_roadmap_id and user_id = (select auth.uid());
  if not found then
    raise exception '내 로드맵이 아니에요' using errcode = 'insufficient_privilege';
  end if;
  insert into public.shared_roadmaps (owner_id, source_roadmap_id, origin_type, origin_label, title, target_job, admission_year, program, slots, additions, terms, after_graduation)
  select r.user_id, r.id, 'student', '재학생 · 익명', r.title, r.target_job, p.admission_year, r.program, r.slots, r.additions, r.terms, r.after_graduation
  from (select (select admission_year from public.profiles where user_id = r.user_id) as admission_year) p
  on conflict (source_roadmap_id) where source_roadmap_id is not null do update
    set title = excluded.title, target_job = excluded.target_job, program = excluded.program, slots = excluded.slots,
        additions = excluded.additions, terms = excluded.terms, after_graduation = excluded.after_graduation, origin_label = excluded.origin_label
  returning id into shared_id;
  return shared_id;
end;
$$;

alter table public.shared_roadmaps
  add constraint shared_roadmaps_student_anonymous_label
  check (origin_type <> 'student' or origin_label is not distinct from '재학생 · 익명') not valid;

update public.shared_roadmaps
set origin_label = '재학생 · 익명'
where origin_type = 'student' and origin_label is distinct from '재학생 · 익명';

alter table public.shared_roadmaps validate constraint shared_roadmaps_student_anonymous_label;
