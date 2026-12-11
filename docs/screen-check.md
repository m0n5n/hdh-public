# 화면 자동 점검

<!-- found:start -->
## 찾은 것과 고친 것(AC-1, 2026-12-02)

화면에서 본 것 8개(지시문)와 이 점검·e2e가 새로 찾은 것이다. 고친 것은 테스트 이름을 함께 적는다.

| # | 찾은 것 | 원인 | 고친 방법 | 상태 | 확인 |
|---|---|---|---|---|---|
| 1 | #yoon 졸업 시기가 홈 2028년 8월, 진로 로드맵 2029년 8월 | 로드맵만 "바꿀 트랙(융합보안학과)" 기준이 기본값 | 로드맵 기본 기준을 지금 트랙으로. 바꿀 트랙 기준은 골랐을 때만, 화면 위에 "바꿀 트랙 기준으로 보는 중" 한 줄 | 고침 | `tests/consistency-sweep.test.ts`, `e2e/consistency.e2e.ts` |
| 2 | 홈 카드 안에서 "전공 21 / 78"과 "전공 48학점 남음"이 함께 | 학점 한 줄은 지난 학기까지, 남은 학점은 이번 학기 포함 | 카드의 모든 숫자를 이번 학기 포함 판정 하나로(전공 30 / 78 ↔ 48학점). 기준 한 줄을 카드 아래에 | 고침 | 같은 테스트(8명 모두 b − a = 남은 전공) |
| 3 | 스크롤하면 고정 머리 뒤로 본문 글자가 비침 | 머리가 반투명 + 흐림 | 로그인 뒤 머리는 스크롤하면 불투명한 면 | 고침 | `e2e/overlap.e2e.ts` |
| 4 | "홈 화면에 추가" 안내가 로드맵 내용을 가림 | 화면 위에 떠 있는 띠 | 떠 있는 띠를 없애고 홈 맨 아래 한 줄과 설정의 한 줄로 | 고침 | `e2e/overlap.e2e.ts` |
| 5 | 지난 일정(10월 수강신청)이 "이번 학기 체크 0/7"에 그대로 | 체크 목록이 날짜를 보지 않음 | 날짜가 지난 항목은 "지남 n"으로 접고 진행 수에서 뺌(체크한 것은 그대로 셈) | 고침 | `tests/cycle.test.ts`, `tests/consistency-sweep.test.ts` |
| 6 | 학기 중인데 "달성률 0%" | 수강 중 과목을 못 한 것으로 셈 | 학기 중에는 "마침 n · 하는 중 n · 아직 n", 달성률은 학기가 끝난 뒤에만 | 고침 | `tests/consistency-sweep.test.ts`, `e2e/roadmap-use.e2e.ts` |
| 7 | 로드맵 머리 "13개 가운데 6개가 없어요"와 진단 "로드맵에 넣을 준비 7개" | 두 곳이 서로 다른 쪽을 셈 | 한 셈법으로: "목표 준비 13개 · 마침 0 · 로드맵에 있음 7 · 없음 6" | 고침 | `tests/consistency-sweep.test.ts`, `tests/roadmap-review.test.ts` |
| 8 | 같은 과목의 이수구분이 홈 "전필", 로드맵 "일선" | 1번과 같음(바꿀 트랙 기준) | 1번과 함께 | 고침 | `e2e/consistency.e2e.ts` |
| 9 | 상담 카드의 남은 학점·총학점이 다른 화면과 다름(옛 체험 학생 #yoon, 숫자는 AH에서 지움) | 상담 카드만 지난 학기까지 판정 | 카드도 이번 학기 포함 판정과 대표 로드맵의 졸업 학기로(위험 신호 규칙은 그대로) | 고침 | `e2e/consistency.e2e.ts`, `docs/demo-check.md` |
| 10 | PC에서 옆 열(고정)이 머리 아래로 1px 들어감 | 옆 열 top 72px < 머리 높이 73px | 옆 열 top을 80px로 | 고침 | `e2e/overlap.e2e.ts` |
| 11 | 포트폴리오 학기 띠의 과목 이름이 잘리는데 전체 이름을 볼 수 없음 | 말줄임만 있고 title 없음 | 이름 전체를 title로 | 고침 | 이 점검 ⑦ |
| 12 | 소개(/about) 휴대폰에서 "지금까지" 제목이 두 줄에서 잘림 | 두 줄 자르기 | 자르지 않고 끝까지 | 고침 | 이 점검 ⑦ |

점검이 잡았지만 문제가 아닌 것(검사를 다듬었다): 머리 검색 버튼의 낭독기 글자(PC에서는 `display:none`), 비교과 역량 영역마다 다른 "a / 250점", 시트 바탕막의 "닫기"(같은 이름 버튼이 키보드로 닿음), `/career` → `/roadmap`(목표 시트로 열림). 눌러도 아무 일 없는 버튼은 #yoon PC에서 0건.
<!-- found:end -->

사용법: `npm run build && npm run screen-check` 한 줄. 이 표(모든 화면 × 체험 학생 × 두 폭)를 다시 만들고, 이어서 심사 전 점검(`e2e/judging/sweep.judging.ts`: 빈 값·잘린 글자·죽은 링크·화면끼리 다른 졸업 시기)을 돌려 표를 화면에 찍는다. 서버는 스스로 띄웠다 내린다(`scripts/run-screen-check.mts`). 바깥 링크까지 보려면 `npm run screen-check -- --external`, 자료 신뢰 화면의 바깥 주소만 빨리 보려면 `npm run check-links`.

`scripts/screen-check.mts`로 src/app의 화면 37개(화면 id 36개는 바로가기, /design-gallery은 주소로)를 체험 학생 8명 × 폭 1440·375px(592번)로 열어 본 결과다. 배포 빌드(`npm run build` → `next start`)에서 돌렸다. 스크린숏은 `screen-check-output/`(커밋하지 않음).

검사: ① 콘솔 오류·페이지 오류 ② 오류 화면("화면을 그리지 못했어요"·"찾는 화면이 없어요") ③ 요청한 주소에 닿지 못함 ④ 가로 넘침(scrollWidth > clientWidth) ⑤ 깨진 내부 링크(src/app에 없는 주소). 본문(main) 글자가 120자 미만인 경우가 있으면 "내용 거의 없음".

AC-1에서 더한 검사: ⑦ 글자 잘림(말줄임·여러 줄 자르기로 잘렸는데 전체 글을 볼 방법이 없는 곳) ⑧ 같은 화면에 같은 이름의 숫자(총학점·전공·교양·비교과 "a / b", 졸업 연월)가 다른 값으로 두 번(바꾸기 전·후를 나란히 보이는 화면은 제외) ⑨ 화면 낭독기용 글자(sr-only)가 보이거나, 보이는 글과 나란히 있어 두 번 읽히는 곳 ⑩ 키보드로 갈 수 없는 누를 것 ⑪ 눌러도 아무 일 없는 버튼(한 학생·한 폭에서 내용 안 버튼을 하나씩 눌러 봄, `--dead-buttons yoon@1440`).

결과: 정상 33 · 문제 0 · 내용 거의 없음 4

| 화면 | 주소 | 판정 | 가장 짧은 본문(자) | 내용 |
|---|---|---|---|---|
| home | `/` | 정상 | 965 | - |
| input | `/input` | 정상 | 1302 | - |
| login | `/login` | 정상 | 903 | - |
| status | `/status` | 정상 | 335 | - |
| activities | `/activities` | 정상 | 507 | - |
| notices | `/notices` | 정상 | 8904 | - |
| todo | `/todo` | 정상 | 408 | - |
| roadmap | `/roadmap` | 정상 | 2350 | - |
| overseas | `/overseas` | 정상 | 4166 | - |
| change | `/change` | 정상 | 4214 | - |
| explore | `/explore` | 정상 | 141 | - |
| community | `/community` | 정상 | 131 | - |
| design | `/design` | 정상 | 139 | - |
| career | `/career` | 정상 | 2350 | 의도된 모습: /roadmap의 시트로 열림 |
| portfolio | `/portfolio` | 정상 | 1014 | - |
| admin | `/admin` | 정상 | 2063 | - |
| consult | `/consult` | 정상 | 595 | - |
| consult-view | `/consult/view` | 내용 거의 없음 | 34 | 본문 120자 미만 16건(모든 학생·폭) · 의도된 모습: 공유 링크(# 뒤 요약판)로 열어야 내용이 보임. 링크 없이 열면 빈 화면 |
| advisor | `/advisor` | 내용 거의 없음 | 88 | 본문 120자 미만 16건(모든 학생·폭) · 의도된 모습: 지도교수 체험 화면: 받은 상담 카드가 없으면 빈 화면 |
| navigate | `/navigate` | 정상 | 218 | - |
| plan | `/plan` | 정상 | 208 | - |
| check | `/check` | 정상 | 277 | - |
| act | `/act` | 정상 | 123 | - |
| help | `/help` | 정상 | 393 | - |
| inbox | `/inbox` | 정상 | 383 | - |
| settings | `/settings` | 정상 | 230 | - |
| compare | `/compare` | 정상 | 1021 | - |
| glossary | `/glossary` | 정상 | 2343 | - |
| sources | `/sources` | 정상 | 4847 | - |
| my-data | `/my-data` | 정상 | 198 | - |
| privacy | `/privacy` | 정상 | 304 | - |
| changes | `/changes` | 정상 | 12057 | - |
| plan-quick | `/plan/quick` | 내용 거의 없음 | 119 | 본문 120자 미만 7건(lee@375, park@375, kim@375, han@375, choi@375, seo@375, cho@375) |
| help-features | `/help/features` | 정상 | 1377 | - |
| about | `/about` | 정상 | 847 | - |
| guide | `/guide` | 정상 | 559 | - |
| design-gallery | `/design-gallery` | 내용 거의 없음 | 36 | 오류 문구 판정 제외: 디자인 갤러리의 "빈 화면 · 불러오는 중 · 오류" 견본(src/features/gallery/components/Gallery.tsx StateView)이 같은 문구를 보여 줌<br>본문 120자 미만 16건(모든 학생·폭) |
