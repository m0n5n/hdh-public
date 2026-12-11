# 화면끼리 숫자 같음 — 고치기 전(AE-1, 2026-12-03)

재현: main `4148b24` 배포 빌드(로컬 `next start`), 노트북 1440×900, 가상 학생 한다온(#han, 3학년 2학기).
옛 저장값은 `e2e/fixtures/stale-han.json`(예전 체험 학생 한다온이 경제 트랙이던 때의 가상 로드맵 + 지금 데이터에 없는 임시 코드 GE100·EC101·CS101·EC305·EF220·EF310·FR210)을 `localStorage["hdh-demo-v1"]`에 넣었다.

## 재현한 숫자

| 항목 | 홈(/) | 로드맵(/roadmap) | 졸업요건 | 비교과(/activities) |
|---|---|---|---|---|
| 졸업 시기(옛 저장값) | 2031년 8월 · 정규보다 7학기 늦음 | 2031년 8월쯤 / "자동으로 채우면 2028년 8월" | (조합은 프로필 기준) | - |
| 트랙(옛 저장값) | - | 기업ㆍ경제분석트랙 + 경제금융투자트랙 | 제1트랙 빅데이터트랙 + 제2트랙 웹공학트랙 | - |
| 남은 전공(옛 저장값) | 전공 0 / 78 · 78학점 남음 | 기업ㆍ경제분석트랙 전공필수 15학점 부족 | 남은 전공 30학점 | - |
| 지난 학기 카드(옛 저장값) | - | 1-1 "0학점 · GE100, EC101", 1-2 "0학점 · CS101" | - | - |
| 이번에 넣기(옛 저장값) | 카드 "재정학", 목록 "경제정책 종합설계" | - | - | - |
| 목표 준비(옛 저장값) | 로드맵에 있음 0 · 없음 13 | 같음 | - | - |
| 비교과(새 방문) | 330점 남음 | - | 470 / 800 | 남은 370 · 졸업 인정 430 · "이월 40점이 다음 학기에 먼저 들어가요" |
| 첫 화면 D-day(12-03) | 트랙변경 신청하기(2027.1.18~1.22) D-50 | | | |

새로 방문한 브라우저(옛 저장값 없음)에서는 졸업 시기(2028년 2월)·트랙(빅데이터 + 웹공학)·남은 전공(30)은 화면마다 같았다. 비교과와 D-day는 새 방문에서도 달랐다.

## 값을 어디서 읽고 어디서 세는지

| 값 | 저장 | 읽기·계산 | 같은 값을 따로 둔 곳(원인) |
|---|---|---|---|
| 학과·트랙·학번(기준 연도)·현재 학기 | 체험 학생: `src/data/scenarios/*.json` → `lib/school` `demoStudents()` → `features/demo/state.tsx` `STUDENTS`. 내 정보: `hdh-me-v1`.student | `useApp().student` | 로드맵마다 `slots`(`hdh-demo-v1`.roadmaps[id][].slots). 대표 로드맵의 slots가 프로필과 다르면 로드맵 화면만 다른 조합으로 센다 — **원인 1**(옛 시드가 남음, 버전 없음) |
| 로드맵 과목 | `hdh-demo-v1`.roadmaps | `features/demo/state.tsx` `loadSaved` → `referenceRoadmap`(lib/change/auto.ts) | 없는 코드는 학점 0·일반선택으로 조용히 들어감(`features/names.ts` courseName이 코드를 그대로) |
| 졸업 시기 | - | `lib/roadmap/check.ts` `checkRoadmap().graduationTerm` → 홈 `expectedGraduation`(features/home/useHub.ts), 로드맵 결론, 졸업요건 | 계산은 한 곳. 옛 로드맵이 대표면 모든 화면이 그 로드맵으로 센다 |
| 남은 학점 | - | `features/status/basis.ts` `basisAssessment`(이번 학기 포함) | 같음 |
| 비교과 졸업 인정·남은 점수 | 학생 값 `extracurricularPoints`(430) + `carryOverPoints`(40) | ① `lib/engine/evaluate.ts` `report.extracurricular.earned` = 430(이월 뺌) ② `lib/roadmap/check.ts` 로드맵대로·이번 학기 포함 판정 = 470(이월 넣음) ③ `features/extracurricular/viewModel.ts` earned = `student.extracurricularPoints`(430) + "이월 40점이 다음 학기에" ④ `lib/extracurricular/operated.ts` `pointSummary.recognized` = 430 | **원인 2**: 네 곳이 이월을 다르게 셈 |
| D-day | - | `features/landing/viewModel.ts` → `plannedChangeTodo().due`(신청 끝날)까지 | **원인 3**: 아직 열리지 않은 신청도 끝날(1.22)까지 세어 D-50(첫날 1.18까지는 D-46). 값은 브라우저에서 오늘 날짜로 센다(`useCalendarToday`) |
| 학기 수강 한도 | `common.json` registration | `lib/roadmap/check.ts` `termCreditCapOf`(이월만), `creditRulesOf`·`auto-plan.ts`·`lib/change/index.ts`(각자 `max(18+3, 21)`) | 성적우수의 "F 없음"·"이월과 중복 불가"가 데이터에 없음 |
| 트랙변경 마지막 기회 | `change-rules.json` trackChange 3~7 + `_unverified` | `lib/calendar/alerts.ts`(신청 날짜의 다음 학기 순번), `lib/consult/signals.ts`(current + 1 ≥ 7) | 1월(6학기 뒤)을 마지막으로 봄, 2학기 뒤 1월에도 안내 |
| 이번에 넣기 | - | 홈 카드 = `pickTopTodos()[0]`, 지금 할 일 목록 = 그 나머지 | 목록이 카드의 할 일을 빼고 보여 서로 다른 과목처럼 보임 |
