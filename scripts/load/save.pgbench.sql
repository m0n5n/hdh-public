\set n random(1, 1400)
\set term random(1, 8)
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', md5('load-' || :n)::uuid::text, true);
update public.roadmaps set terms = jsonb_set(terms, array[(:term - 1)::text, 'items', '0', 'status'], '"enrolled"') where is_representative;
commit;
