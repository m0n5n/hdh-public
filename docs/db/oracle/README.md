# 오라클로 옮길 때(S-3)

학교 답변(2026-11-30): DB 스키마는 공개할 수 없고, 필요하면 **오라클로 개발**하기를 권한다. HDH는 지금 Supabase(PostgreSQL)로 시연하고, 오라클로 옮길 때의 대응을 이 문서와 DDL 초안(`ddl.sql`)으로 둔다. **코드 동작은 바꾸지 않았다.**

- `ddl.sql`: 아래 대응대로 쓴 DDL 초안. **오라클에서 실행 확인을 하지 못했다**(이 작업 환경에 오라클이 없음). 기준 판은 Oracle 19c
- 학생 데이터 표 이름은 S-1 연결 자리(`src/lib/school/ports.ts`)와 같게 했다: `STUDENT_PROFILES`, `TRANSCRIPT_ENTRIES`, `ENROLLMENT_ENTRIES`, `EXTRACURRICULAR_SUMMARIES`
- 함께 볼 문서: [학교 API 요청안](../../api/README.md), [아키텍처 5절](../../architecture.md), [결정 33](../../decisions.md)

## 무엇이 바뀌고 무엇이 그대로인가

| 부분 | 오라클로 옮기면 |
|---|---|
| 계산(`src/lib/engine` 등)과 화면 | 그대로. 데이터베이스를 모른다 |
| 규칙 데이터(Git JSON) | 그대로. `HDH_CUR` 스키마는 배포 때 채우는 읽기 전용 사본(지금의 `curriculum` 스키마와 같은 역할) |
| 학생 데이터 읽기 | 학교 API를 쓰면 저장하지 않는다(S-1 `schoolApi`). 표는 학생이 직접 넣은 값·시연 값용 |
| 로그인 | Supabase Auth → 한성대 통합 로그인(S-1 `AuthProvider`). 비밀번호 칸 없음 |
| 행 수준 보안 | PostgreSQL RLS → 오라클 VPD(`DBMS_RLS`) 또는 앱 서버에서 본인 행만 묻기(아래) |
| RPC(데이터베이스 함수) | PostgREST `rpc()` → 앱 서버 API + PL/SQL 패키지 `HDH_API` |

## 자료형

| PostgreSQL | 오라클 19c(초안 기준) | 21c 이상 / 23ai | 메모 |
|---|---|---|---|
| `uuid` | `VARCHAR2(36 CHAR)` | 같음(또는 `RAW(16)`) | 문자열로 두어 앱의 id(문자열)와 그대로 맞춘다. 기본값은 `SYS_GUID()`를 8-4-4-4-12로 끊은 값. `RAW(16)`은 공간이 작지만 앱에서 바꿔야 해 고르지 않았다 |
| `gen_random_uuid()` | `SYS_GUID()` 가공 | 23ai `UUID()` | 상담 링크 토큰처럼 추측되면 안 되는 값은 `SYS_GUID`(순서가 보일 수 있음)를 쓰지 않고 앱 서버가 암호학적 난수로 만든다 |
| `jsonb` | `CLOB CHECK (x IS JSON)` | 21c `JSON` 형 | 키 존재 검사 `?` → `JSON_EXISTS`, `->>` → `JSON_VALUE` |
| `jsonb_typeof(x) = 'array'` | `IS JSON`만(배열 여부는 앱 서버) | `IS JSON (STRICT)` + `JSON_EXISTS(x, '$[0]')` 등 | |
| `pg_column_size(x) <= n` | `LENGTH(x) <= n`(글자 수 어림) | 같음 | 바이트 상한은 앱 서버에서도 본다 |
| `jsonb_array_length` | 앱 서버에서 검사 | `JSON_VALUE(x, '$.size()')` | |
| `timestamptz` + `now()` | `TIMESTAMP WITH TIME ZONE DEFAULT SYSTIMESTAMP` | 같음 | |
| `date` | `DATE` | 같음 | 오라클 `DATE`는 시각도 담는다. 날짜만 넣는다 |
| `text` | `VARCHAR2(n CHAR)`(검사의 글자 수 상한을 n으로), 긴 것은 `CLOB` | 23ai는 `VARCHAR2` 32767 | `CHAR` 단위로 잡아 한글 길이를 글자 수로 센다 |
| `boolean` | `NUMBER(1) CHECK (x IN (0, 1))` | 23ai `BOOLEAN` | 앱의 true/false ↔ 1/0 변환은 앱 서버 한 곳에서 |
| `smallint`, `integer`, `bigint` | `NUMBER(4)`, `NUMBER(10)`, `NUMBER(19)` | 같음 | |
| `numeric(3, 2)` | `NUMBER(3, 2)` | 같음 | |
| `smallint[]`, `text[]` | JSON 배열 문자열(`IS JSON`) | `JSON` 형 | 검색하지 않는 짧은 목록(개설 학기, 키워드) |
| `uuid[]`(`kept_by`) | 따로 표 `CONSULT_SHARE_KEEPERS` | 같음 | 검색·권한에 쓰는 목록은 표로 나눈다 |
| `generated always as identity` | 같음(12c 이상) | 같음 | 시퀀스를 따로 만들 필요 없음 |
| `~ '정규식'` | `REGEXP_LIKE(x, '정규식')` | 같음 | |
| 스키마 `curriculum`, `public` | 사용자(스키마) `HDH_CUR`, `HDH` | 같음 | |

## 표마다 대응(`supabase/migrations`의 모든 표)

| PostgreSQL 표 | 오라클 표 | 기본값·시퀀스 | 색인 | 달라지는 점 |
|---|---|---|---|---|
| `curriculum.releases` | `HDH_CUR.RELEASES` | identity | `GIT_SHA` 유일 | |
| `curriculum.courses` | `HDH_CUR.COURSES` | — | PK | `offered smallint[]` → JSON 문자열 |
| `curriculum.units` | `HDH_CUR.UNITS` | `KEYWORDS '[]'` | PK | `keywords text[]` → JSON |
| `curriculum.unit_versions` | `HDH_CUR.UNIT_VERSIONS` | identity | `(UNIT_ID, YEAR_FROM)` 유일 | `operating_years` → JSON |
| `curriculum.unit_courses` | `HDH_CUR.UNIT_COURSES` | — | 복합 PK | |
| `curriculum.prerequisites` | `HDH_CUR.PREREQUISITES` | — | 복합 PK | |
| `curriculum.substitutions` | `HDH_CUR.SUBSTITUTIONS` | — | 복합 PK | |
| `curriculum.requirement_rules` | `HDH_CUR.REQUIREMENT_RULES` | — | 복합 PK | `body` → CLOB JSON |
| `curriculum.extracurricular_programs` | `HDH_CUR.EXTRACURRICULAR_PROGRAMS` | — | PK | |
| `curriculum.jobs` | `HDH_CUR.JOBS` | `KEYWORDS '[]'` | PK | |
| `curriculum.job_links` | `HDH_CUR.JOB_LINKS` | — | 복합 PK | |
| `auth.users`(Supabase) | `HDH.APP_USERS` | `SYS_GUID` | `SSO_SUBJECT` 유일 | 통합 로그인 고유 id·학번 해시만. 비밀번호 없음 |
| `public.staff` | `HDH.STAFF` | `SYSTIMESTAMP` | PK | 앱 계정에 권한을 주지 않는다(DBA만) |
| `public.profiles` | `HDH.STUDENT_PROFILES` | `UPDATED_AT` 트리거 | PK | `slots jsonb` → `SLOT_PRIMARY`·`SLOT_SECONDARY`·`SLOT_MINOR` 칸. 연결 자리의 학년·학적 상태·복학 학기·지난 휴학 칸을 더함 |
| `public.student_records` | `HDH.TRANSCRIPT_ENTRIES` | identity | `USER_ID`, `(USER_ID, TERM, CODE)` 유일 | `course_code` → `CODE`, 학점·이수구분·재수강 칸을 더함(연결 자리 TranscriptEntry) |
| (없음) | `HDH.ENROLLMENT_ENTRIES` | — | `(USER_ID, TERM, CODE)` PK | 이번 학기 수강 과목(지금은 로드맵 "수강 중" 항목) |
| `public.activity_records` | `HDH.EXTRACURRICULAR_ACTIVITIES` | identity | `USER_ID` | |
| (없음) | `HDH.EXTRACURRICULAR_SUMMARIES` | — | PK | 누적·이월·학기별 포인트(연결 자리 ExtracurricularSummary) |
| `public.roadmaps` | `HDH.ROADMAPS` | `SYS_GUID`, 트리거 | `USER_ID`, 대표 하나: 함수 기반 유일 색인 `CASE WHEN IS_REPRESENTATIVE = 1 THEN USER_ID END` | 부분 색인(`where`)이 없어 함수 기반 색인으로. 10개 제한은 문장 트리거(행 트리거는 ORA-04091) |
| `public.error_reports` | `HDH.ERROR_REPORTS` | identity | — | 크기 제한 검사 그대로 |
| `public.shared_roadmaps` | `HDH.SHARED_ROADMAPS` | `SYS_GUID` | 원본 하나당 하나: 일반 유일 색인(NULL은 색인 안 됨), 목록 색인, `slots` gin → JSON 검색 색인(선택) | 열 권한(SELECT)은 뷰로 |
| `public.community_posts` | `HDH.COMMUNITY_POSTS` + 뷰 `COMMUNITY_POSTS_PUBLIC` | identity | `(COMBO_KEY, CREATED_AT DESC)` | 글쓴이 id 숨기기: 오라클은 SELECT 열 권한이 없어 `USER_ID`를 뺀 뷰만 앱에 준다 |
| `public.usage_events` | `HDH.USAGE_EVENTS` | identity | brin → 달마다 구간 분할 + 지역 색인 | 2년 지난 구간은 `DROP PARTITION`으로 정리 |
| `public.consult_shares` | `HDH.CONSULT_SHARES` + `HDH.CONSULT_SHARE_KEEPERS` | 토큰은 앱 서버 난수 | 학생 색인, 보관자 색인 | `kept_by uuid[]`(gin) → 따로 표. 이름·학번 금지 검사는 `JSON_EXISTS`로 그대로 |
| `public.consult_notes` | `HDH.CONSULT_NOTES` | `SYS_GUID` | 학생 색인 | 결정 5개 제한은 앱 서버 |
| `public.consult_proposals` | `HDH.CONSULT_PROPOSALS` | `SYS_GUID` | 공유 색인 | |
| (초안) `consents`, `sync_logs`(`supabase/drafts`) | 아직 옮기지 않음 | | | 학교 연동 방식이 정해지면 같은 규칙으로 |

## 행 수준 보안(RLS)·열 권한의 대안

지금 Supabase는 브라우저가 데이터베이스에 바로 붙고(PostgREST), RLS가 "본인 행만"을 지킨다. 오라클로 옮기면 브라우저는 데이터베이스에 붙지 않고 **앱 서버 하나**가 붙는다. 그래서 두 방법이 있다.

| | A. 오라클 VPD(`DBMS_RLS`) | B. 앱 서버에서 본인 행만 묻기 |
|---|---|---|
| 방법 | 앱 서버가 로그인 확인 뒤 `HDH_SESSION.SET_USER(user_id)`로 세션 문맥을 넣고, 정책 함수가 모든 SQL에 `USER_ID = SYS_CONTEXT('HDH_CTX','USER_ID')`를 붙인다(`ddl.sql` 6절) | 앱 서버의 모든 쿼리에 `WHERE USER_ID = :me`를 넣는다. 저장소 계층 한 곳에서만 SQL을 만든다 |
| 장점 | 앱 코드에 실수(조건 빠뜨림)가 있어도 데이터베이스가 막는다. 지금 RLS와 같은 성질이라 `supabase/tests`의 시험을 그대로 옮길 수 있다 | 오라클 판·라이선스와 상관없다. 이해하기 쉽고, 학교 DBA의 특별 권한이 필요 없다 |
| 단점 | VPD는 Enterprise Edition 기능이다(학교 판 확인 필요). 연결 풀에서 문맥을 요청마다 바꾸고 지워야 한다(지우지 않으면 앞 사용자 문맥이 남음). 정책 함수가 느리면 모든 쿼리가 느려진다 | 조건을 한 번 빠뜨리면 남의 행이 보인다. 시험(남의 id로 읽기)이 꼭 있어야 한다 |
| 열 권한 | 오라클은 SELECT 열 권한이 없다 → 뷰(`COMMUNITY_POSTS_PUBLIC`). INSERT·UPDATE 열 권한은 있다 | 앱 서버가 돌려줄 열을 고른다 |

**권하는 것**: 학교가 Enterprise Edition이면 **A + B 함께**(앱 서버도 조건을 넣고, VPD가 한 번 더 막는다). 아니면 B로 하고, `supabase/tests/plain-postgres`의 "남의 행 읽기·쓰기" 시험을 앱 서버 API 시험으로 옮긴다.

조건이 여러 갈래인 표:

| 표 | 지금 RLS | 오라클 |
|---|---|---|
| `CONSULT_SHARES` | 학생 본인, 또는 보관한 지도교수(만료·끔 전) | 정책 함수를 따로: `STUDENT_ID = 나 OR (나 ∈ KEEPERS AND REVOKED = 0 AND EXPIRES_AT > SYSTIMESTAMP AND 나는 지도교수)` |
| `CONSULT_PROPOSALS` | 제안한 교수, 또는 카드 주인 학생 | 정책 함수 또는 `HDH_API` 패키지로만 |
| `SHARED_ROADMAPS` | 누구나 숨기지 않은 것 읽기, 운영자만 쓰기 | 읽기는 뷰(숨김 빼고 공개 열만), 쓰기는 `HDH_API`(운영자 확인) |
| `COMMUNITY_POSTS` | 같은 조합만 읽기·쓰기 | 정책 함수 `COMBO_KEY = 내 조합`. 조합은 학교 연동 값으로만 채운다(결정 31의 알려진 한계가 풀림) |
| `USAGE_EVENTS`, `ERROR_REPORTS` | 넣기만(익명 포함), 본인 신고만 읽기 | 앱 계정에 INSERT만. 읽기는 운영 통계 함수로만 |

## Supabase 전용 기능을 쓰는 곳과 바꿀 방법

| 기능 | 쓰는 곳 | 오라클·학교 환경에서 |
|---|---|---|
| Auth(`auth.users`, `auth.uid()`) | 모든 학생 표의 `user_id` 기본값·외래 키, 모든 RLS 정책, 함수 안의 `(select auth.uid())` | `HDH.APP_USERS` + 통합 로그인(S-1 `AuthProvider`). `auth.uid()` → `SYS_CONTEXT('HDH_CTX','USER_ID')`(VPD) 또는 앱 서버의 로그인 사용자. 기본값 대신 앱 서버가 넣는다 |
| 역할 `anon`·`authenticated`와 표·열 권한(`grant`·`revoke`) | 모든 마이그레이션 | 앱 계정 역할 `HDH_APP_ROLE` 하나. 익명/로그인 구분은 앱 서버가 한다 |
| RPC(PostgREST `rpc()`) | `set_representative_roadmap`, `share_roadmap`, `unshare_roadmap`, `count_shared_roadmap`, `my_combo_key`, `my_community_post_ids`, `is_staff`, `is_advisor`, `read_consult_share`, `keep_consult_share`, `admin_usage_daily`, `admin_combo_trends`, `admin_export_roadmaps`, `admin_consult_daily`, `admin_feedback_daily`(화면 코드: `src/features/consult/remote.ts`의 `rpc`) | PL/SQL 패키지 `HDH_API`의 프로시저·함수(정의자 권한, 지금의 `security definer`와 같음) + 앱 서버 API(`/api/...`). `returns table` → 파이프라인 함수 또는 `SYS_REFCURSOR` |
| `security definer` + `set search_path = ''` | 운영 통계·공유 함수 | 정의자 권한 패키지(기본). 이름은 늘 `HDH.` 붙여 쓴다 |
| PL/pgSQL 트리거 | `touch_updated_at`, `limit_roadmaps` | 오라클 트리거(`ddl.sql` 5절). 10개 제한은 문장 트리거 |
| `raise exception ... using errcode` | 함수의 오류 | `RAISE_APPLICATION_ERROR(-200xx, ...)`. 앱 서버가 번호를 화면 오류 종류로 바꾼다 |
| Storage | 쓰지 않음 | — |
| Realtime, Edge Functions | 쓰지 않음(결정 31·32: 익명 쓰기 건수 제한은 고도화 때) | 앱 서버의 요청 제한으로 |
| `supabase gen types`(`database.types.ts`) | 아직 만들지 않음 | 앱 서버 API의 zod 스키마(S-1 `schema.ts`와 같은 방식) |
| CSP `connect-src 'self'`(Supabase를 붙이면 프로젝트 주소 하나를 더함) | `next.config.ts` | 앱 서버가 같은 주소면 그대로, 다르면 그 주소를 더한다 |

## 옮기는 순서(제안)

1. 학교 개발 환경에서 `ddl.sql`을 돌려 오류를 고친다(판·표 공간·Enterprise 여부 확인)
2. 교육과정 사본(`HDH_CUR`)을 배포 스크립트로 채운다(Git JSON → INSERT)
3. 앱 서버에 저장소 계층을 하나 만들고(학생 표는 연결 자리 이름 그대로), `HDH_SESSION.SET_USER`를 요청마다 부른다
4. `supabase/tests/plain-postgres`의 스모크 시험(남의 행 읽기·쓰기 막힘, 열 숨기기, 크기 제한)을 오라클용으로 옮긴다
5. 화면의 저장 부분(`features/demo/state.tsx`의 저장, `features/consult/remote.ts`)을 앱 서버 API로 바꾼다. 계산과 화면은 바꾸지 않는다
