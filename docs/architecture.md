# 구조와 운영: 1,400명에서 수천 명까지

OT 평가 기준 2번(시스템 안정성·유지보수 관리 편의성)에 답하는 문서다. 결과 보고서의 "과제 내용"과 상세 매뉴얼에 그대로 옮겨 쓴다.

## 1. 한 장 요약

```
브라우저(학생)                                   Vercel(정적 파일·서버 함수)          Supabase(PostgreSQL)
┌──────────────────────────────┐   화면·규칙 JSON   ┌──────────────────┐   읽기·쓰기   ┌───────────────────────────┐
│ 화면(features/*)              │ ◀──────────────── │ Next.js 빌드 결과  │              │ profiles, student_records │
│   ↓ viewModel                 │                    │ (CDN 캐시)        │              │ roadmaps(문서 1개 = 1행)   │
│ 계산(lib/change → roadmap     │ ── 저장·불러오기 ──────────────────────────────▶ │ shared_roadmaps, posts     │
│      → engine → curriculum)   │                                                    │ usage_events(넣기만)       │
│ 규칙 데이터(data/*.json)       │                                                    │ 행 수준 보안 + 운영자 함수   │
└──────────────────────────────┘                                                    └───────────────────────────┘
```

> 지금 상태(2026-12-23): 배포된 앱은 **서버 저장과 로그인 없이** 돈다. 학생이 넣은 값은 그 브라우저에만 남는다. 그림 오른쪽의 Supabase는 표 · 행 수준 보안 · 권한 시험까지 마쳤고 앱과의 연결은 남았다. 과목별 계획 인원 SQL(`docs/db/course-demand.sql`)은 초안이며 적용하지 않았다.

- 졸업요건 판정, 로드맵 점검, 트랙 변경 확인은 모두 브라우저에서 한다. 서버를 붙여도 저장과 불러오기만 한다.
- 규칙 데이터는 빌드에 묶여 CDN에서 내려간다. 학생이 몰려도 계산 때문에 서버가 느려지지 않는다.

## 2. 규모 어림

| 항목 | 어림 | 근거 |
|---|---|---|
| 사용자 | 첫해 신입생 1,400명, 4년 누적 약 6,000명 | OT |
| 로드맵 | 학생당 평균 3개, 최대 10개(데이터베이스가 강제) | |
| 로드맵 크기 | 평균 8KB, 최대 64KB(데이터베이스가 강제) | 8학기 × 학기당 10항목 |
| 로드맵 저장 공간 | 6,000명 × 3개 × 8KB ≈ 150MB | |
| 사용 기록 | 학생당 하루 30건 × 1,400명 × 180일 ≈ 760만 행/년, 행당 약 150B ≈ 1.1GB/년 | 2년 보관 뒤 삭제 |
| 몰리는 때 | 수강신청 주간, 11월 트랙 선택, 학기 초 | OT |

몰리는 때에도 서버가 하는 일은 "로그인 → 내 로드맵 몇 개 읽기 → 저장" 정도다. 학생 한 명이 한 번 저장할 때 쓰는 행은 `roadmaps` 1행이다(학기·항목을 표로 쪼개지 않은 이유, decisions.md 11).

## 3. 안정성을 지키는 장치

| 위험 | 막는 곳 | 확인 방법 |
|---|---|---|
| 규칙 데이터 오타(과목 코드, 학점, 학번 범위 겹침, 선수과목이 돌고 돎) | `tests/data.test.ts`가 모든 JSON을 형식·관계까지 검사. 하나라도 틀리면 배포되지 않음 | GitHub Actions(ci) |
| 계산이 틀림 | 사람이 손으로 계산한 정답을 먼저 적은 시나리오 테스트(체험 학생 8명, 모두 가상 인물), 경계 상황 테스트 | `npm test` |
| 지원하지 않는 기준(예: 4.3 만점)이 조용히 들어옴 | 데이터를 읽을 때 멈추고 파일 이름을 알려 줌 | `tests/rules.test.ts` |
| 계산할 수 없는 조합(같은 트랙 두 번, MD를 전공 자리에) | `BundleError`로 막고 화면은 까닭을 보여 줌 | `tests/rules.test.ts` |
| 다른 학생의 기록이 보임 | 모든 학생 표에 행 수준 보안. 공개 로드맵의 공개자 열과 커뮤니티 글쓴이 열은 열 권한으로 차단 | `supabase/tests/plain-postgres/run.sh`(Supabase 기본 권한을 흉내 낸 PostgreSQL 16에서 확인, CI `db-smoke`) |
| 로드맵이 끝없이 늘어남 | 학생당 10개, 로드맵당 64KB, 사용 기록 props 2KB, 오류 신고 context 4KB를 데이터베이스가 강제 | 같은 스크립트 |
| 로그인 없는 기록으로 사용자 수가 부풀려짐 | 운영자 통계가 로그인 사용자(`users`)와 익명 세션(`anon_sessions`)을 나눠 셈(`docs/decisions.md` 31) | 같은 스크립트 |
| 익명·중복 응답으로 "도움 됐나요?" 비율이 바뀜 | 로그인 학생마다 그날 그 화면의 마지막 답만 세고 익명은 따로 셈(`docs/decisions.md` 32) | 같은 스크립트 |
| 대표 로드맵이 두 개 | 부분 유일 색인 | 같은 스크립트 |
| 운영자 화면에서 개인 정보가 새어 나감 | 운영자는 `admin_*` 함수로 모아 센 값만 봄, 내보내기는 가명 번호 | 같은 스크립트 |
| 사용 기록 표가 커져 느려짐 | 시간순 BRIN 색인, 2년 지난 행 삭제 | 운영 절차 4번 |
| 상담 링크 하나가 수백 MB로 풀려 교수님 브라우저가 멈춤(압축 폭탄) | 링크 16,384자, 푼 크기 64KB 상한 | `tests/consult.test.ts` |
| 화면에 끼어든 스크립트가 브라우저에 저장된 성적을 바깥으로 보냄, 다른 사이트가 앱을 덮어씌움 | 보안 헤더(CSP: 바깥 스크립트·전송·끼워 넣기 차단, X-Frame-Options 등)(`docs/decisions.md` 32) | `tests/security-headers.test.ts`, `e2e/security-headers.e2e.ts` |

## 4. 운영 절차

| 할 일 | 언제 | 누가 | 어떻게 |
|---|---|---|---|
| 새 학년도 교육과정 반영 | 매년 1~2월 | 센터 + 개발 담당 | 단위 JSON의 `versions`에 새 판을 더하고(앞 판은 고치지 않음) PR. 테스트가 통과하면 배포 |
| 폐지·이름 변경 과목 | 수시 | 개발 담당 | `substitutions.json`에 한 줄 |
| 트랙 변경·전부(과) 기준 변경 | 학사 안내가 바뀔 때 | 개발 담당 | `change-rules.json`의 해당 값과 출처 주소 |
| 졸업 동문·학과 추천 로드맵 올리기 | 학기마다 | 센터(운영자 계정) | 관리자 화면에서 올리기(`shared_roadmaps`, 운영자 정책, 서버 연결 뒤) |
| 공개 로드맵·게시글 숨기기 | 신고가 있을 때 | 센터 | 관리자 화면에서 숨김(`is_hidden`, 서버 연결 뒤) |
| 사용 통계 보기 | 학기 말 | 센터 | `admin_usage_daily`, `admin_combo_trends` |
| 사용 기록 정리 | 매년 3월 | 개발 담당 | `delete from public.usage_events where created_at < now() - interval '2 years'` |
| 운영자 추가·삭제 | 담당자 바뀔 때 | 개발 담당 | Supabase 대시보드에서 `staff` 표에 한 줄(정책이 없어 화면에서는 못 고침) |

## 5. 학교 통합 시스템으로 옮길 때

센터는 1~2년 뒤 스마트자기관리시스템·이클래스·종합정보시스템을 합친 통합 시스템을 만든다(OT). 그때 다시 만들 필요가 없도록 나눠 두었다.

| 부분 | 옮기는 법 |
|---|---|
| 규칙 데이터(`src/data/curriculum`) | JSON 그대로 쓰거나 `curriculum` 스키마 사본을 학교 데이터베이스로 |
| 계산(`src/lib`) | 화면·서버를 모르는 TypeScript 함수라 다른 화면에서도 그대로 불러 쓸 수 있음 |
| 학생 데이터 | `profiles`, `student_records`, `roadmaps`를 학교 학사 데이터 연동으로 바꿈(`supabase/drafts/advanced_login_sync.sql`) |
| 사용 기록 | 통합 시스템 설계의 근거 자료로 넘김(가명 처리 상태) |
| 학교 데이터 연결 자리 | `src/lib/school`(S-1): 읽기 전용 인터페이스 6개와 구현 demo·dummy·schoolApi. 학교 API가 오면 `SCHOOL_API_BASE_URL`과 `HDH_SCHOOL_SOURCE=schoolApi`만 설정하고, 응답 모양이 다르면 `schema.ts`·`map.ts`만 고친다. 계산·화면은 그대로 |
| 학교에 요청할 API | [docs/api/school-data-api.yaml](api/school-data-api.yaml)(OpenAPI 3.1), 설명 [docs/api/README.md](api/README.md), 담당자용 한 쪽 [docs/api/요청-요약.md](api/요청-요약.md) |
| 통합 로그인 | `AuthProvider`(S-1). 사용자 고유 id + 학번 해시(선택)만 받고 비밀번호는 받지 않는다. OIDC·SAML 어느 쪽이든 "학교 로그인 화면으로 보내기" 모양은 같다 |
| 데이터베이스(오라클) | [docs/db/oracle/README.md](db/oracle/README.md)(자료형·표마다 대응·VPD와 앱 서버 대안·Supabase 전용 기능), DDL 초안 [docs/db/oracle/ddl.sql](db/oracle/ddl.sql)(실행 확인 전). 학생 표 이름은 연결 자리와 같다 |
| 시험용 학생 | 더미 학생 생성기(S-2, [docs/dummy-data.md](dummy-data.md)). 학교 공개 교육과정 위에서 시드를 고정해 만든다 |

2026-11-30 학교 답변(스키마 공개 불가, 오라클 권장, 더미 권장, 채택 뒤 API 제공)에 따라 학교 스키마를 기다리지 않고 연결 자리와 우리 API 명세로 간다(결정 33).

## 2026-11-25 추가

- `lib/engine/reassign.ts`: 제1·제2트랙이 함께 인정하는 과목의 배치 계산(`suggestReassignment`). `evaluate()`를 배치마다 다시 돌리는 순수 함수다.
- `lib/roadmap/terms.ts`: 학기 순번과 달력 학기를 나눴다(`calendarOf`, `upcomingCalendar`). 휴학 학생의 개설 학기 검사가 여기서 맞춰진다.
- `evaluate()`의 `liberalDetail`: 교양 세부 요건. 문장은 `features/status/viewModel.ts`가 만든다.
- `checkChange()`의 `pending`과 `graduation.afterIfDenied`: 일반선택으로 들은 과목의 이수구분 변경 여부에 따라 달라지는 값.
- 앱 화면: `src/app/<화면>/page.tsx`는 `src/features/<화면>/components`의 컴포넌트를 불러오기만 한다. 전체 틀과 체험 모드 상태는 루트 레이아웃의 `DemoShell`(`src/features/demo`)이 감싼다. 체험 데이터는 브라우저 저장소에서 읽으므로 `ClientOnly`로 브라우저에서만 그리고, 서버 HTML에는 틀(불러오는 중)만 나간다. 그래서 모든 화면은 정적 파일로 배포되고(`○ Static`), 사용자가 늘어도 서버 계산이 늘지 않는다(계산은 학생 브라우저에서 한다).
- `lib/extracurricular`: 비교과 프로그램 목록 검사(`parseExCatalog`), 맞춤 추천 점수(`rankPrograms`), 졸업 기준까지 학기별 계획(`planPoints`), 학기 한도와 이월 계산(`recognizePoints`). 로드맵 점검(`checkRoadmap`)도 비교과를 `recognizePoints`로 센다. 로드맵에 넣는 일은 `lib/roadmap/activities.ts`(`autoPlanActivities`, `addProgramToRoadmap`, `recommendForRoadmap`)가 한다. 프로그램 목록은 교육과정 데이터와 따로 `src/data/extracurricular/programs.json`에 두어 학기마다 그 파일만 바꾼다.
- 로그인 서비스로 바꿀 때는 `src/features/demo/state.tsx`의 저장 부분(localStorage)을 Supabase `roadmaps`, `usage_events`를 쓰는 저장소로 바꾼다. 화면과 계산 코드는 그대로 둔다.

