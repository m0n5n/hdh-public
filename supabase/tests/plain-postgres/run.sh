#!/bin/bash
# Supabase 없이 일반 PostgreSQL(16 기준)에서 마이그레이션과 행 수준 보안을 빠르게 확인하는 스크립트.
# 00_auth_stub.sql이 Supabase의 auth 스키마와 anon/authenticated 역할을 최소한으로 흉내 낸다.
# 실제 Supabase에서는 이 스크립트 대신 `npx supabase db reset`(로컬) 또는 `npx supabase db push`(원격)를 쓴다.
# 사용: PGURL=postgres://postgres@localhost:5432/hdh_check bash supabase/tests/plain-postgres/run.sh
set -euo pipefail
cd "$(dirname "$0")"
: "${PGURL:?PGURL 환경 변수에 비어 있는 확인용 데이터베이스 주소를 넣어 주세요}"
psql "$PGURL" -v ON_ERROR_STOP=1 -q -f 00_auth_stub.sql
for f in ../../migrations/*.sql; do psql "$PGURL" -v ON_ERROR_STOP=1 -q -f "$f"; done
out="$(mktemp)"
for f in 10_rls_smoke.sql 20_sharing_smoke.sql 30_hardening_smoke.sql 40_feedback_smoke.sql 50_sharing_privacy_smoke.sql 60_admin_stats_smoke.sql 70_shared_roadmap_count_smoke.sql 80_write_limit_smoke.sql 90_course_demand_draft_smoke.sql; do
  psql "$PGURL" -q -f "$f" 2>&1 | tee -a "$out"
done
# 기대 결과: 10번은 "A sees records 1", "B sees A records 0", "B sees A roadmaps 0", "OK: B blocked", "OK: bad term rejected", "anon sees records 0", "OK: curriculum hidden from anon"
#           20번은 "OK:"로 시작하는 줄만 나오고 "FAIL"이 없어야 한다. "B sees same-combo posts 1", "C sees other-combo posts 0", "C reads events 0"
#           30번은 "OK:"로 시작하는 줄만 나오고 "FAIL"이 없어야 한다. "staff screen_view users 1, anon_sessions 50, events 51"
#           40번은 "OK:"로 시작하는 줄만 나오고 "FAIL"이 없어야 한다. "staff feedback status helpful 1, responses 2, anon_responses 30"
#           50번은 댓글의 부모 글·공개 로드맵의 내부 식별자·운영자의 숨김 권한을 검증한다.
#           60번은 운영자 통계 함수의 실행 권한과 반환 열을 검증한다.
#           70번은 공개 로드맵의 중복 집계 제한과 개별 집계 기록 권한을 검증한다.
#           80번은 도배 제한(커뮤니티·피드백·로드맵 공개·상담 공유)이 기준을 넘으면 막고(PT429) 다른 사람은 막지 않는지 검증한다.
#           90번은 아직 적용하지 않은 초안(docs/db/course-demand.sql)을 만들어 시험하고 되돌린다. 개인이 드러나는 뺄셈, 운영자 권한, 잘못된 모양의 로드맵을 본다.
# FAIL이나 ERROR 줄이 하나라도 있으면 실패로 끝낸다(CI의 db-smoke가 이 종료 코드를 본다).
if grep -nE "FAIL|ERROR" "$out"; then
  echo "RLS 스모크 테스트 실패: 위 줄을 확인하세요" >&2
  exit 1
fi
echo "RLS 스모크 테스트 통과"
