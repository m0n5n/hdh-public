# 시간표 짜 보기(/timetable, AF-6)

다음 학기 과목 카드를 주간 격자(월~금, 1교시 ~ 저녁)에 끌어 놓아 시간표를 짜 본다. 결정 배경은 `docs/decisions.md` 51.

## 자료

| 무엇 | 어디 | 만드는 법 |
|---|---|---|
| 개설 과목 · 분반 · 요일 · 교시(2026-1 · 2026-2) | `src/data/timetable/2026-1.json`, `2026-2.json` | `node --experimental-strip-types scripts/timetable/build.mts --write` (원자료 `data-sources/school/시간표/hdh_timetable_2026-1_2026-2.csv`, 교수 이름 없음) |
| 학교 강의시간 칸(월 · 수 · 목 75분, 화 · 금 50분) | `src/data/rules/class-periods.json` | 2026-1 수강신청 안내 p.10을 옮겨 적음(손으로) |
| 학기 기간(.ics) | `src/data/calendar/haksa-2026-2027.json`의 개강 · 종강 | 학사일정 가져오기 |

2027-1 계획은 2026-1, 2027-2 계획은 2026-2 시간표를 "지난해 같은 학기 기준 예상"으로 쓴다(`src/lib/timetable/index.ts` `TERM_DATA`). 화면 머리에 "기준: 2026-1 · 받은 날 2026-12-04"와 학교 시간표 조회 링크가 나온다.

시간 정보가 있는 과목(2026-12-04): 2026-1 681 / 744(92%), 2026-2 681 / 778(88%). 나머지는 온라인 · 사이버만 있거나 classroom 칸이 빈 과목이라, 학생이 학교 칸에 직접 놓는다. 시간이 있는 과목은 집으면 분반 자리(점선)가 보이고, 겹치면 안 겹치는 다른 분반을 권한다.

classroom 칸("탐구관307 월5M~6M,수4~5")을 읽는 규칙과 새 학기 시간표를 넣는 순서는 [timetable-update.md](timetable-update.md). 교수 이름 · 강의실은 자료에 넣지 않는다.

## 코드

- 계산: `src/lib/timetable`(겹침 · 좌표 → 칸 · 분반 · 요약 · 판 비교), `reflect.ts`(로드맵 반영), `ics.ts`(캘린더 파일)
- 화면 값: `src/features/timetable/viewModel.ts`(카드 순서: 전공필수 → 늦으면 졸업 밀림 → 목표 과목), 저장: `store.ts`(`hdh-timetable-v1`)
- 화면: `src/features/timetable/components/Timetable.tsx`(Pointer Events 끌기, 키보드, 시트), `TimetableLazy.tsx`(따로 받기)
- 테스트: `tests/timetable-af6.test.ts`, `tests/timetable-classroom.test.ts`(classroom 칸 읽기, 원자료 전체), `e2e/timetable.e2e.ts`, 휴대폰 360 · 412 점검은 `e2e/mobile-layout.e2e.ts`

## 추천 시간표로 채우기(D-037)

이미 놓은 과목은 두고 나머지를 겹치지 않는 분반으로 놓는다(`fillPlan`). 학점 한도 안에서 전공필수 · 늦으면 졸업이 밀리는 과목 학점 → 전체 학점 → 저녁 수업 적게 → 공강 많게 → 1교시 적게 순으로 고른다. 규칙 계산이라 같은 입력이면 같은 답이고, 시간 정보가 없는 과목은 놓지 않고 몇 과목인지 알린다. 판 고르기는 격자 위 한 곳이다.

## 키보드

과목 카드나 놓은 블록에서 스페이스로 집는다 → 화살표 ←→ 요일, ↑↓ 시간 칸(분반이 있는 과목은 분반) → 스페이스(또는 Enter)로 놓는다. Esc는 취소, 블록에서 Delete는 빼기. 움직일 때마다 화면 낭독기가 자리를 읽는다.
