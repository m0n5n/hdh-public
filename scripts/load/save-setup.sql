-- 저장 부하 시험 준비: 가상 학생 1,400명과 대표 로드맵(학기 8개, 과목 48개). 비어 있는 시험용 데이터베이스에서만 쓴다.
insert into auth.users (id) select md5('load-' || g)::uuid from generate_series(1, 1400) g;
insert into public.profiles (user_id, admission_year, affiliation, program, slots, completed_terms)
  select md5('load-' || g)::uuid, 2027, '시험', 'convergence-1', '{"primary":"load"}', 0 from generate_series(1, 1400) g;
insert into public.roadmaps (user_id, title, program, slots, is_representative, terms)
  select md5('load-' || g)::uuid, '부하 시험', 'convergence-1', '{"primary":"load"}', true,
    (select jsonb_agg(jsonb_build_object('term', t, 'items', (select jsonb_agg(jsonb_build_object('kind', 'course', 'code', 'L' || t || c, 'status', 'planned')) from generate_series(1, 6) c))) from generate_series(1, 8) t)
  from generate_series(1, 1400) g;
analyze public.roadmaps;
