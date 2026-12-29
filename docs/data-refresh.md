# 자료 다시 받기와 시연 전날 체크리스트

학교 자료는 손으로 JSON을 고치지 않고, 원자료(CSV·원문)를 `data-sources/`에 두고 스크립트로 바꾼다. 이 문서는 자료마다 **언제 · 어디서 · 어떤 스크립트로 · 무엇을 확인하는지**를 한곳에 모은다. 자세한 규칙은 각 자료의 문서를 따른다.

## 기준일 배지와 "새로 받아야 해요"(M-6)

공지·모집 중 비교과·시간표·수업계획서·학사일정·자격증 일정 화면에는 같은 모양의 기준일 배지(`src/features/sources/components/FreshBadge.tsx`)가 붙는다. 기준일은 자료 신뢰 목록(`src/data/sources/sources.json`, `npm run sources:index`가 만든다)의 확인일이고, 기간 계산은 `src/lib/freshness`(테스트 `tests/freshness.test.ts`)가 한다.

| 배지 | 기준일(자료 신뢰의 자료) | 새로 받아야 하는 때 |
| --- | --- | --- |
| 공지 | `notices` 확인일 | 기준일 + 7일 |
| 모집(모집 중 비교과) | `operated` 확인일 | 기준일 + 7일 |
| 자격증 일정 | `certifications` 확인일 | 기준일 + 30일 |
| 시간표 | `catalog` 확인일 | 기준일 뒤 첫 수강신청 시작일(다음 학기 시간표가 나오는 때로 어림, 확인 필요) |
| 수업계획서 | `course-style` 확인일 | 위와 같음 |
| 학사일정 | 데이터에 담긴 마지막 일정 | 마지막 일정 다음 날 |

기간이 지나면 배지가 주황 "새로 받아야 해요"로 바뀌고, 자료 신뢰(`/sources`)의 그 자료 카드에도 같은 말이 붙는다. 체험 기준 날짜(학사일정 화면)를 바꾸면 미리 볼 수 있다.

## 화면에서 바꾸기: 운영 대시보드 › 자료 관리 (D-060)

학사일정 · 모집 중 비교과 · 교육과정표(트랙 · 학과 하나씩)는 명령 없이 화면에서 바꾼다(`/admin?tab=data`).

1. 바꿀 자료를 고르고 엑셀 표를 머리글까지 복사해 붙여 넣는다(CSV 파일도 된다). 처음이면 "지금 표 불러오기"로 모양을 본다.
2. 고칠 곳이 있으면 줄 번호와 함께 나온다. 없으면 새로 들어옴 · 바뀜 · 빠짐과 적용하면 달라지는 것을 본다.
3. "이 브라우저에 적용"을 누르면 이 브라우저의 모든 화면이 새 자료로 바뀐다. 눈으로 확인하고, 아니면 "처음 자료로 되돌리기".
4. 모든 학생에게 보이려면 화면이 준 파일을 GitHub 저장소의 적힌 자리에 새 브랜치로 올려 PR을 만든다. 시험이 통과하면 합친다.

자료만 바꾼 PR에서는 지금 자료의 값을 적어 둔 시험을 건너뛰고(`tests/baseline.ts`), 끝-끝 시험은 모든 화면이 열리는지만 본다(`npm run e2e:data`). 자료 목록(`sources.json`)과 가상 학생 수요표(`src/data/dummy`)는 시험과 빌드 앞에서 저절로 다시 만든다(`npm run derive`). 그다음에 코드를 고치는 사람이 시험의 값을 새 자료로 고치고 `tests/baseline.ts`의 BASELINE을 바꾼다.

## 자료별 다시 받는 방법

| 자료 | 어디서(학교 페이지) | 스크립트 | 무엇을 확인 | 자세한 문서 |
| --- | --- | --- | --- | --- |
| 공지(현장실습·IPP·추천채용·교환학생·해외연수) | 한성대 공지사항 https://hansung.ac.kr/hansung/6172/subview.do, 대학일자리플러스센터 추천채용 https://career.hansung.ac.kr/ko/recruitment/recommend | `node --experimental-strip-types scripts/notices/import-csv.mts <공지.csv> <원자료.json…>` → 미리보기 뒤 `--write` | 분류별 건수, "주의" 줄(게시판 분류와 다른 줄), 마감 해석 | `docs/notices-import.md` |
| 비교과 연간 목록·모집 중 | 스마트자기관리시스템 모집 목록, 학교 비교과 연간 목록 | `scripts/extracurricular/import-annual.mts` (모집 중 CSV 날짜를 바꿔서) → `--write` | 프로그램 수, 모집 마감일, 역량 매칭 | `docs/extracurricular-import.md` |
| 비교과 운영 기록·회차 | 스마트자기관리시스템 원자료 JSON | `import-sessions.mts`, `import-operated.mts`(연간 목록을 다시 만든 뒤) | 운영 기록 수, programIds 연결 | `docs/extracurricular-import.md` 8절 |
| 교외 비교과 배점표 | 학교 포인트 규정·배점표 | `scripts/extracurricular/import-points.mts <배점표.csv> --write` | 항목 수, 한도 | `docs/extracurricular-import.md` |
| 자격증과 시험 일정 | 큐넷·시행기관 공지(각 `_source`) | `npm run certifications:build` → `-- --write` | 넣지 않은 자격, 뺀 회차, 접수 기간 | `docs/certifications-import.md` |
| 시간표(개설 학기) | 시간표 및 강의계획서조회 https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp | `node --experimental-strip-types scripts/curriculum-timetable.mts` → `--write` | 대조한 과목 수, not-latest-year·seasonal-only 표시 | `docs/curriculum-import.md` "개설 학기를 시간표와 대조하기" |
| 수업계획서(수업 스타일) | 같은 페이지의 강의계획서 | `node --experimental-strip-types scripts/course-style.mts <수업스타일_과목별.csv>` → `--write` | 과목 수, 평가 비율 합 경고(warnings) | `scripts/course-style.mts` 머리 주석 |
| 학사일정 | 학부학사일정 https://www.hansung.ac.kr/hansung/6096/subview.do | `node --experimental-strip-types scripts/calendar-import.mts <학사일정.csv>` → `--write` | 새 학년도 일정, 신청 기간 kind | `scripts/calendar-import.mts` 머리 주석 |
| 교육과정(트랙·학과·MD) | 학교 홈페이지 교육과정소개 표, Micro Degree 안내 | `scripts/curriculum-csv.mts`, `curriculum-md.mts`, `curriculum-prereq.mts` | 새 판은 기존 판을 고치지 않고 더한다 | `docs/curriculum-import.md` |
| 교양 | 교양 이수요건 원자료 | `npm run liberal:import` | `tests/liberal-import.test.ts` | `docs/curriculum-import.md` "교양 넣기" |
| 해외 프로그램 | 교환학생·해외연수 CSV | `scripts/overseas/import.mts` | 프로그램 수, 교류대학 | `docs/overseas.md` |
| 상담 창구·대학원·학점 인정 제도 | 각 `_source` 페이지 | `scripts/consult-import.mts`, `grad-import.mts`, `credit-sources-import.mts` | 확인 필요(`_unverified`) 수 | 각 스크립트 머리 주석 |
| 학교 원문 검색 색인·자료 신뢰 목록 | (위 자료에서 만든다) | `npm run qa:index`, `npm run sources:index` (빌드 때 자동) | `tests/qa.test.ts`, `tests/sources.test.ts` | — |

자료를 다시 받은 PR에는 근거가 된 학교 페이지 주소를 적고, 다른 팀원 한 명이 원자료와 대조한다(CLAUDE.md "규칙 데이터 다루기"). 다시 받은 뒤에는 `npm run sources:index`로 확인일을 갱신한다.

## 시연 전날 체크리스트

1. `git pull` 뒤 `npm ci`
2. 공지·모집 중 비교과를 새로 받는다(7일이 지났으면 배지가 "새로 받아야 해요"). 자격증 일정은 30일이 지났는지 본다
3. `npm run sources:index` → `/sources`에 "새로 받아야 해요"가 없는지 본다
4. 다섯 가지 검사: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run e2e`
5. 배포 주소에서 PC와 휴대폰으로 시연 흐름을 한 번씩: 체험 학생 → 홈, 성적표 붙여넣기(송바름 80학점), 로드맵 과목 넣기 → 되돌리기, 상담 카드 → QR 링크(같은 흐름이 `e2e/demo-flows.e2e.ts`)
6. 시연 기기에서 홈 화면에 추가해 두고, 비행기 모드로 마지막 본 화면이 열리는지 본다(서비스 워커는 배포 빌드에서만 동작)
7. 시연 브라우저의 내 데이터를 내보내기로 받아 두고(`/my-data`), 시연 직전에 모두 지우기로 깨끗한 상태에서 시작한다
8. `src/data/changes/changes.json` 맨 위가 이번 배포 내용인지 본다

## 업데이트 노트

`src/data/changes/changes.json`의 `entries` 맨 위에 PR마다 한 줄을 더한다. 사람이 읽는 말로, git log·`docs/design-changelog.md`·`docs/decisions.md`에 있는 사실만 쓴다.

```json
{ "date": "2026-12-01", "kind": "feature", "title": "짧은 제목", "body": "무엇이 바뀌었는지 한두 문장(~해요)", "ref": "PR 번호 또는 D-번호" }
```

`kind`는 `feature`(새 기능) · `data`(학교 자료) · `design`(디자인) · `fix`(고침). `tests/mydata-changes.test.ts`가 날짜·종류 형식을 확인한다.
