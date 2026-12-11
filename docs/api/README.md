# 학교 데이터 API(요청안)와 연결 자리

2026-11-30 학교 답변: DB 스키마는 보안상 공개할 수 없고, 필요하면 오라클로 개발하며, 데이터는 더미로 만들어 쓰기를 권한다. 채택된 팀에는 API 형식으로 줄 수 있다(지금은 최근 보안 사건으로 불가).

그래서 HDH는 학교 스키마를 기다리지 않고 두 가지를 먼저 만든다.

1. **연결 자리**(`src/lib/school`): 학교 데이터가 들어올 인터페이스와 구현 세 가지(demo·dummy·schoolApi)
2. **우리가 원하는 API 명세**(`docs/api/school-data-api.yaml`, OpenAPI 3.1): 학교에 "이 모양으로 주세요"라고 내미는 문서

발표 한 줄: **채택되면 학교 API 주소를 환경 변수에 넣고 schoolApi 구현을 켜기만 하면 된다. 계산과 화면은 그대로다.**

학교 담당자에게 보낼 한 쪽 요약은 [요청-요약.md](./요청-요약.md).

## 연결 자리 구조

```
학교 API(채택 뒤) ──▶ schoolApi.ts ──▶ schema.ts(zod 검사) ──▶ map.ts(학교 모양 → 연결 자리 값 → Student)
체험 학생 JSON   ──▶ demo.ts     ─┐                                   │
더미 학생(S-2)   ──▶ dummy.ts    ─┴─▶ roster.ts ──────────────────────┘
                                                                      ▼
                                                   lib/engine(졸업요건 판정) · 화면(바뀌지 않음)
```

| 파일 | 하는 일 |
|---|---|
| `ports.ts` | 읽기 전용 인터페이스 6개: `StudentProfileSource`(학적), `TranscriptSource`(성적표), `EnrollmentSource`(이번 학기 수강), `CurriculumSource`(교육과정), `ExtracurricularSource`(비교과), `AuthProvider`(통합 로그인) |
| `schema.ts` | 학교 응답 형식(zod). 이 명세의 `components.schemas`와 같은 모양. 통과하지 못하면 엔진에 들어가지 않는다 |
| `map.ts` | `mapSchoolProfile`·`mapSchoolTranscript`·`toCourseRecords`·`assembleStudent`: 학교 응답 → 학생 값(`StudentSchema`). 트랙 이름 → 단위 id, 계절학기 → 정규 학기, 트랙 인정 → 영역 |
| `demo.ts` | 지금 체험 학생 8명과 이번 학기 수강 과목. 체험 모드 동작 그대로 |
| `dummy.ts` | 더미 학생(S-2 생성기 출력, 모두 `_dummy: true`) |
| `schoolApi.ts` | 학교 API에 붙는 자리. `SCHOOL_API_BASE_URL`이 없으면 `SchoolNotConnectedError`("채택 후 연결") |
| `server.ts` | 서버 전용 입구(`import 'server-only'`). 학교 API 구현은 여기로만 가져온다 |
| `config.ts` | 어느 구현을 쓸지 정하는 한 곳. 브라우저는 demo, 서버는 `HDH_SCHOOL_SOURCE`(demo·schoolApi) |

- 화면 쪽에서 체험 학생·교육과정을 직접 가져오던 곳(`features/demo/state.tsx`, `features/demo/data.ts`)은 이제 연결 자리를 거친다.
- 학교 API 코드가 브라우저 번들에 들어가지 않는지는 `scripts/check-school-bundle.mts`(CI, 빌드 뒤)와 `tests/school.test.ts`가 확인한다.
- 시험: `tests/school.test.ts`가 세 구현에 같은 질문을 던져 같은 판정이 나오는지 본다(schoolApi는 지어낸 응답으로).

### 환경 변수(이름만, 값은 배포 환경에만)

| 이름 | 쓰는 곳 | 비고 |
|---|---|---|
| `HDH_SCHOOL_SOURCE` | 서버 구현 고르기 | `demo`(기본) · `schoolApi` |
| `SCHOOL_API_BASE_URL` | 학교 API 주소 | 없으면 "채택 후 연결" 오류 |
| `SCHOOL_SSO_AUTHORIZE_URL` | 통합 로그인 시작 주소 | OIDC 가정. 없으면 체험 안내 |
| `SCHOOL_SSO_CLIENT_ID` | 통합 로그인 클라이언트 id | 비밀 값(클라이언트 시크릿)은 이 저장소 코드에 쓰지 않는다 |

모두 `NEXT_PUBLIC_`을 붙이지 않는다(브라우저로 나가지 않게).

## 엔드포인트와 쓰는 곳

| 엔드포인트 | 범위(scope) | 쓰는 화면·계산 |
|---|---|---|
| `GET /me` | `hdh.profile` | 학번별 교육과정 판 고르기, 소속별 말투, 졸업 시기, 휴학 타임머신 |
| `GET /me/records` | `hdh.records` | 이수 현황, 남은 학점, 평점, 재수강 한도, 졸업 내비 |
| `GET /me/enrollments?term=` | `hdh.records` | 로드맵의 "이번 학기 수강 중", 다음 학기 자동 배치 |
| `GET /me/extracurricular` | `hdh.extracurricular` | 비교과 800점까지 계획, 맞춤 비교과 추천 |
| `GET /curriculum/{admissionYear}/units` | 없음(공개) | 규칙 데이터 대조(배포 전) |
| `GET /timetable/{term}` | 없음(공개) | 개설 학기·분반 대조(배포 전) |

필드마다 "왜 필요한지"는 명세의 `x-hdh-why`에 적었다.

## 최소 수집

- **요청하지 않는 것**: 이름(선택 필드 `displayName`만, 인사 한 줄), 연락처, 주민등록번호, 주소, 학번 원문, 교수 이름, 상담 기록, 장학·등록금.
- 학번이 필요하면 단방향 해시(`studentNoHash`)로만 받는다.
- 성적은 계산에 꼭 필요한 칸(학기·코드·학점·성적·이수구분·재수강·트랙 인정)만.

## 인증

- 한성대 통합 로그인(OIDC 인가 코드 + PKCE 가정). 학교가 SAML을 쓰면 HDH 서버가 SAML 응답을 받아 같은 범위로 바꾼다. 어느 쪽이든 HDH가 받는 것은 **사용자 고유 id(sub) + 학번 해시(선택)**뿐이다.
- **비밀번호는 HDH가 절대 받지 않는다.** 로그인 화면의 "한성대 통합 로그인으로 계속하기"는 `AuthProvider.startLogin()`을 부르고, 학교 로그인 화면으로 보내거나(연결 뒤) 체험 안내를 보인다(지금).
- 범위(scope)를 셋으로 나눈다(`hdh.profile`, `hdh.records`, `hdh.extracurricular`). 학생이 비교과를 빼고 동의하면 그 화면만 직접 입력으로 안내한다.
- 토큰은 서버 메모리와 HttpOnly 쿠키에만 두고 브라우저 저장소(localStorage)에 두지 않는다. 세션 쿠키 확인(`currentUserId`)은 학교 로그인 방식이 정해진 뒤 만든다.

## 캐시·보관·로그

- 학생 응답은 `Cache-Control: private`, 5~10분. HDH 서버 메모리에만 두고 데이터베이스에 저장하지 않는다(요청마다 묻고 계산한 뒤 버린다).
- 학생이 저장하는 것은 자기 로드맵(계획)뿐이고, 행 수준 보안으로 본인 것만 읽고 쓴다(`supabase/migrations`).
- 로그에는 엔드포인트·응답 시간·상태 코드·형식 오류 칸 이름만 남긴다. 성적·과목 값은 남기지 않는다(`SchoolResponseError`가 칸 이름만 담는 이유).
- 학교 API가 3초 안에 답하지 않으면 "불러오지 못했어요"로 멈추고 체험·직접 입력을 안내한다(CLAUDE.md 원칙 2와 같은 기준).

## 교육과정

교육과정의 원본은 Git의 JSON(`src/data/curriculum`)이다. 학교 API가 교육과정을 주더라도 화면에 바로 쓰지 않고, 배포 전에 대조해 차이를 사람이 확인한 뒤 규칙 데이터로 넣는다(CLAUDE.md "규칙 데이터 다루기"). 그래서 `CurriculumSource.current()`는 세 구현 모두 같은 값(Git JSON)을 준다.

## 지금 공개 자료로 대신하는 것

| 필요한 자료 | 지금 쓰는 공개 자료 | 출처 | HDH 파일 |
|---|---|---|---|
| 교육과정(트랙·학과 과목표, 이수구분) | 학교 홈페이지 각 트랙 "교육과정소개" 표(2026-11-26 확인) | https://www.hansung.ac.kr/hansung/6081/subview.do → 단과대학 → 트랙 → 교육과정소개 | `src/data/curriculum/units` |
| 교양 요건 | 상상력교양대학 교육과정소개, 교양교육과정 이수학점 | https://hansung.ac.kr/LibArt/5417/subview.do , https://www.hansung.ac.kr/hansung/6219/subview.do | `src/data/curriculum/common.json` |
| 졸업 학점·이수 과정 | 전공교육과정 이수 학점 | https://www.hansung.ac.kr/hansung/6218/subview.do | `src/data/curriculum/programs.json` |
| 마이크로디그리 | Micro Degree 안내 | https://www.hansung.ac.kr/hansung/6215/subview.do | `src/data/curriculum/units/md-*.json` |
| 시간표(개설 학기·분반) | 시간표 및 수업계획서조회(로그인 없이 공개, 2025-1~2026-겨울) | https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp | `src/data/curriculum/catalog.json`(offered, recentOfferings) |
| 비교과 프로그램 목록 | 2026학년도 HS 학생성공 비교과 교육과정 가이드북, 스마트자기관리시스템 공개 목록 | https://hsportal.hansung.ac.kr/ko/board/notice/view/23439 , https://hsportal.hansung.ac.kr/ko/program/all | `src/data/extracurricular` |
| 학사일정 | 학부학사일정 | https://www.hansung.ac.kr/hansung/6096/subview.do | `src/data/calendar/haksa-2026-2027.json` |
| 학생 본인 성적·학적 | 없음(공개 자료가 아님) → 성적표 붙여넣기(브라우저 안에서만), 체험 학생, 더미 학생 | — | `src/lib/entry`, `src/data/scenarios`, `src/data/dummy`(S-2) |

## 학교 응답 모양이 이 명세와 다르면

- 학교 쪽이 맞춰 주기 어려우면 HDH가 `schema.ts`에 학교 모양을 적고 `map.ts`에 변환을 더한다. `ports.ts`와 계산은 바꾸지 않는다.
- 트랙·학과는 이름으로 맞춘다(`resolveUnitId`). 이름이 바뀌었거나 겹치면 학교 코드(`code`)와 우리 단위 id 대응표를 `src/data/curriculum`에 더한다.
- 계절학기는 지금 그해 정규 학기(여름 → 1학기, 겨울 → 2학기)에 붙인다. 확인 필요(`docs/verified-facts.md`).
