# 센터 요구 → 화면 → 시험 (AL-2, 2026-12-23 · D-059 · D-060에서 1·2·3순위 다시 확인, 2026-12-29)

학생성공 · 전공설계센터가 설명회(2026-11-23, `docs/feature-plan.md` 1장)에서 요청한 기능이 어느 화면에서 되고, 무엇이 그것을 확인하는지 적은 표예요.
"되는 것"은 가상 체험 학생으로 지금 눌러 볼 수 있는 것, "체험까지만"은 화면은 있지만 실제 학교 자료나 계정이 이어지지 않은 것이에요.

## 1순위 · 진로 로드맵

| 요구 | 화면 주소 | 확인하는 시험 | 상태 |
|---|---|---|---|
| 1~4학년 계획 | `/login` 1학년 · 3학년 카드 → `/roadmap` 빈 로드맵에서 끌어 놓기 | `tests/blank-start.test.ts`, `e2e/blank-start.e2e.ts`, `tests/roadmap-map.test.ts` | 되는 것 |
| 졸업 후 5년 계획 | `/roadmap` 보드 아래 "졸업하고 뭘 할까요?" › 취업 · 대학원 | `tests/after-road.test.ts`, `e2e/roadmap-map.e2e.ts` | 되는 것. 고르면 3 · 4학년에 할 일이 들어가고 졸업 뒤 5년이 이어짐(결정 73) |
| 교과 · 비교과 · 학사제도 · 교외활동 | `/roadmap` 지도의 줄 4개 | `tests/roadmap-map.test.ts` | 되는 것 |
| 개설 학기 · 학점 한도 · 졸업요건에 맞는 과목만 | `/roadmap` 과목 넣기, 점검 보기 | `tests/roadmap.test.ts`, `tests/check-panel.test.ts` | 되는 것(규칙 자료가 있는 트랙 · 학과) |
| 여러 개 만들고 대표 정하기 | `/roadmap` 제목 옆 이름 → 고르기, `/roadmap?tab=roadmaps` 전체 관리 | `tests/roadmap-manage.test.ts`, `e2e/center-priorities.e2e.ts` | 되는 것(10개까지) |
| 익명 공개 · 검색 · 가져오기 | `/roadmap?tab=shared`(검색 · 가져오기), `/roadmap` ⋯ › 내보내기(이름을 뺀 주소 · 이미지) | `tests/roadmap-use.test.ts`, `e2e/roadmap-use.e2e.ts` | 검색 · 가져오기와 주소로 보내기는 되는 것. 모두에게 공개하기는 안 되는 것: 서버가 있어야 해서 AN-4에서 단추를 내림 |
| 추천 · 우수 로드맵, 선배 로드맵 | `/roadmap?tab=shared`, 1학년 홈의 할 일 | `e2e/center-priorities.e2e.ts`, `tests/admin-dashboard.test.ts` | 체험까지만: 예시 3개는 모두 가상이고 실제 동문 자료가 아님. 가져오면 지난 학기와 수강 중 과목은 그대로 두고 다음 학기부터 바꿈(D-059) |
| 학기 중 점검 | `/roadmap` 지금 학기, `/` 홈 | `tests/roadmap-use.test.ts`, `e2e/consistency.e2e.ts` | 되는 것 |
| 이미지 · 주소 · 포트폴리오로 내보내기 | `/roadmap` 한 장 지도 › 내보내기, `/portfolio` | `e2e/roadmap-use.e2e.ts`, `e2e/flow-polish.e2e.ts` | 되는 것 |

## 2순위 · 트랙 추천과 비교

| 요구 | 화면 주소 | 확인하는 시험 | 상태 |
|---|---|---|---|
| 하고 싶은 일로 트랙 찾기 | `/explore` 맨 위 찾는 칸 | `tests/career-first.test.ts`, `e2e/pairs.e2e.ts` | 되는 것. 책자에 있는 진로와 같은 뜻의 말로 찾음 |
| 이수 내역 · 관심 분야로 트랙 추천 | `/explore` 트랙 조합 | `tests/pairs.test.ts`, `tests/recommend.test.ts`(27개), `e2e/pairs.e2e.ts`, `e2e/consistency.e2e.ts` | 되는 것. 진로는 학교 책자의 글, 맨 아래 "내 기록으로 보면"의 비중은 HDH가 정한 값 |
| 하고 싶은 일이 없을 때 고르기 | `/explore` 찾는 칸 아래 "하고 싶은 일이 아직 없으면" | `tests/interest.test.ts`, `e2e/center-data.e2e.ts` | 되는 것. 해 보고 싶은 활동을 셋까지 고르면 책자의 진로와 조합을 찾음. 적성 검사는 아님 |
| 진로검사 결과나 비슷한 학생을 이용한 추천 | 없음 | 없음 | 안 되는 것: 자료가 없어 만들지 않음 |
| 트랙을 바꾸면 어떻게 되는지 비교 | `/change` | `tests/change.test.ts`, `tests/change-screen.test.ts`, `e2e/consistency.e2e.ts` | 되는 것. 이수구분 인정 여부는 학사운영팀 확인이 필요 |
| 같은 조합 학생 커뮤니티 | `/consult` 물어보기 › 같은 조합 학생에게 묻기, `/community` | `tests/community.test.ts`, `e2e/community-notices.e2e.ts` | 체험까지만: 상담 화면의 한 줄로 들어감. 예시 글은 가상이고, 쓴 글은 내 브라우저에만 남아 다른 학생이 볼 수 없음 |

## 3순위 · 운영자 대시보드

| 요구 | 화면 주소 | 확인하는 시험 | 상태 |
|---|---|---|---|
| 사용 빈도 · 시점 분석 | `/admin?tab=usage` 사용 빈도와 시점 | `tests/admin-dashboard.test.ts` | 체험까지만: 이 브라우저에서 누른 횟수를 날짜와 기능별로 셈. 전체 학생의 기록은 계정과 서버가 생기면 셈 |
| 로드맵 · 조합 · 진로 분석 | `/admin` 한눈에 네 칸, 목표 진로와 학교 자료, 트랙 조합 | `tests/admin-dashboard.test.ts` | 체험까지만: 가상 학생 60명 기준. 비교과 · 자격증 · 과목 수는 학교 자료 |
| 우수 · 추천 로드맵 올리기, 가리기 | `/admin?tab=roadmaps` 추천 로드맵 올리기 → `/roadmap?tab=shared` | `tests/admin-dashboard.test.ts`, `e2e/admin-dashboard.e2e.ts` | 체험까지만: 올리면 같은 브라우저의 학생 화면에 보임. 모든 학생에게 보이려면 서버가 필요 |
| 자료 추출 | `/admin`(과목 수요 · 목표 진로 · 트랙 조합 · 사용 기록 CSV) | `tests/demand.test.ts`, `tests/admin-dashboard.test.ts` | 체험까지만: 가상 학생 60명 기준, 5명 미만은 가림 |
| 계절학기 수요 | `/admin` 계절학기에 열 만한 과목, 학생은 `/status` 자세한 표의 계절학기 카드와 로드맵 이번 학기, 4월 · 10월에는 할 일 | `tests/center-data.test.ts`, `tests/admin-dashboard.test.ts` | 센터 쪽은 체험까지만(가상 학생 60명). 학생 쪽은 되는 것 |
| 자료 바꾸기 | `/admin?tab=data` 학사일정 · 모집 중 비교과 · 교육과정표 | `tests/center-data.test.ts`, `e2e/center-data.e2e.ts` | 표 확인과 이 브라우저 적용은 되는 것. 모든 학생에게 적용하려면 받은 파일을 저장소에 올림 |
| 활용 방안 | `/admin` 구역마다 "~할 때 써요" 한 줄 | `e2e/admin-dashboard.e2e.ts` | 되는 것 |

## 바탕이 되는 것

| 요구 | 지금 | 상태 |
|---|---|---|
| 한성대 통합 로그인 | `/login`에 "학교 연동 뒤 열려요" 한 줄 | 안 되는 것: 학교 승인과 연동 규격이 필요 |
| 성적 · 비교과 자동 불러오기 | 성적표 붙여넣기(`/input`)와 체험 학생 | 체험까지만: 연결 자리(`src/lib/school`)와 요청할 API 명세(`docs/api`)만 있음 |
| 여러 기기에서 이어 보기 | 이 브라우저에만 저장, 파일로 내보내기 · 가져오기(`/my-data`) | 체험까지만: 서버 저장은 켜지 않음 |
| 학사 질문에 답하기 | `/consult` 물어보기(`tests/ask.test.ts`, `e2e/ask.e2e.ts`) | 체험까지만: 학교 원문에 있는 줄만 보여 주고, 처음 보는 질문은 33개 가운데 13개만 앞 세 문단 안에 있었음(`docs/measure/ask.md`). 원문에 없으면 보낼 글을 써 줌. AI는 꺼져 있음 |
| 휴대폰에서 쓰기 | 모든 화면 | 되는 것(390 · 360px 자동 확인, `e2e/mobile-layout.e2e.ts`) |

표를 고칠 때: 화면 주소나 시험 파일 이름이 바뀌면 함께 고쳐요. 파일이 실제로 있는지는 `tests/requirements-map.test.ts`가 확인해요.
