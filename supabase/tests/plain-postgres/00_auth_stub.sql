-- Supabase가 미리 만들어 두는 것의 최소 흉내
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase처럼 public 스키마에 새로 만드는 표·함수·시퀀스 권한을 anon·authenticated에 자동으로 준다.
-- 마이그레이션이 이 기본 권한 위에서 필요한 것만 거두는지 확인하려는 것이다.
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
