# 백엔드·계산 코드 점검 (2026-11-30)

범위: `src/lib`(졸업 판정·로드맵 점검·트랙 변경·자동 배치), `src/features`의 viewModel·데이터 처리 파일(components 제외), `supabase/`, API 경로(`src/app`에 route 파일 없음, Supabase RPC와 학교 API 연결 자리 `src/lib/school`). 화면 모양은 보지 않았다.

함께 본 것: 화면 자동 점검(`docs/screen-check.md`), 핵심 흐름 e2e(`e2e/core-flow.e2e.ts`), 특이한 경우 테스트(`tests/edge-cases.test.ts`).

2026-11-30 Codex 교차검증(2회) 뒤 고침: 4번 수정(수정안 A)을 되돌렸고, 1번의 #han 원인과 4번의 영향 화면(홈 포함)을 실제 계산으로 바로잡았고, 3절 #han 숫자를 실제 초기화 경로(`buildInitialRoadmap`)로 다시 셌고, 보안 항목의 세부 내용은 [보안] 이슈 초안으로만 옮겼다(사용자 요청 "보안 문제는 [보안] 이슈로만").

위험도: **상** 학생이 보는 숫자·결론이 틀리거나 화면이 멈춤 · **중** 특정 조건에서 틀리거나, 고칠 때 숫자가 어긋나기 쉬움 · **하** 유지보수·정리.

## 1. 문제 목록

| # | 위치 | 문제 | 위험도 | 고치는 방법 |
|---|---|---|---|---|
| 1 | `src/lib/roadmap/draft.ts:193` `collectTasks` ↔ `src/lib/roadmap/auto-plan.ts:439` `collectTasks` | 남은 학기 배치기가 둘이다. 트랙 바꾸면?의 졸업 시기(`checkChange` → `draftPlan`)와 홈·로드맵·이수 현황의 기준 계획(`referenceRoadmap` → `autoPlan`)이 다른 배치기로 센다. #han·#choi 모두 초안은 8학기에 다 넣고 홈은 2028년 8월이라, 같은 학생이 트랙 바꾸면? "지금 4학년 2학기"와 홈 "2028년 8월"을 함께 본다. 두 학생의 자동 배치 결과는 다르다(앱 초기화 경로 `buildInitialRoadmap`으로 확인): **#choi**는 기본 안이 전공선택 1과목(T02C015)을 "자리 없음"으로 남겨 실패하고 한 학기 늦춘 안(통과)을 고른다. **#han**은 세 안이 모두 실패해 기본 안을 그대로 보인다. 기본 안은 전공선택 4과목(V020001·V020003·V020005·V020006) "자리 없음"과 비교과 110점 부족, 한 학기 늦춘 안·계절학기 안은 비교과 110점 부족만으로 실패한다. 그래서 #han은 로드맵 결론이 "목표 학기엔 어려워요"이고, 처음 대표 로드맵을 끝까지 들어도 118/130학점으로 12학점이 남는다(3절). #han은 이 문제와 3번 문제가 겹친 경우다 | 상 | 졸업 시기는 한 배치기로만 센다(자동 배치로 모으고 `checkChange.graduation`도 같은 함수로). 그 전에 자동 배치가 넣지 못한 전공선택 과목을 같은 단위의 다른 전공선택 과목·전공선택 학점 칸으로 바꿔 넣게 한다. 시나리오 테스트: #choi 기준 계획 = 8학기. #han은 과목 채우기만 고쳐도 비교과 110점 때문에 3번 문제가 남으므로, 3번 처리 방식을 정한 뒤 기대값을 정한다 |
| 2 | `src/features/explore/components/Plan.tsx:133` `Design` | 학과 소속이 아닌 학생에게는 안내문만 보이는데, 그 전에 세 가지 조합을 `assess`로 계산한다. 기본 비교 대상(빅데이터트랙)이 학생의 제1트랙과 같으면(#han) `BundleError`가 나서 "화면을 그리지 못했어요". 화면 컴포넌트 안에서 계산한다(원칙: 컴포넌트에서 조건 판단·학점 계산 금지) | 상 | 계산을 `features/explore` viewModel로 옮기고 `isDept` 확인 뒤에만 계산, 학생이 이미 고른 단위는 비교 대상에서 뺀다. viewModel 테스트에 #han 추가. 화면 파일이라 이번 점검에서는 고치지 않음 |
| 3 | `src/lib/roadmap/auto-plan.ts:417-420`, `src/features/roadmap/autoPlan.ts:241`, `src/features/summary/viewModel.ts:26` | 비교과가 모자라면(교과 배치로는 채울 수 없는 값) 기본 안·계절학기 안·한 학기 늦춘 안이 모두 "안 됨"이 되고, 결론이 졸업 연월 없이 "목표 학기엔 어려워요"만 된다. 남은 학기에 학기당 200점까지 인정되는데도 같다 | 중 | 비교과 부족을 교과 배치 판정과 나눠(예: `verdict.ok`는 교과, 비교과는 `unmet.points`로 따로) 결론에 연월을 늘 보이고 "비교과 n점 남아요"를 덧붙인다. 기획 판단 필요 |
| 4 | `src/lib/roadmap/auto-plan.ts:432` | 8학기를 마치고 요건을 다 채운 학생(넣을 과목 없음)에게 `verdict.graduation`이 9학기(초과학기)로 나온다. 목표 학기 기본값이 "다음에 다닐 학기"라서. 같은 학생의 **홈**도 9학기다: 기준 계획은 원래 로드맵이고 점검(`checkRoadmap`)은 완료·8학기지만, 홈이 쓰는 `criticalPath`(`src/features/summary/compute.ts:25`)가 목표 학기를 `max(8, 다음 학기)`(`critical-path.ts:126`)로 잡고 졸업 학기를 그 이상(`critical-path.ts:327`)으로 둔다. 로드맵 자동 배치 결론·질문 3개 계획도 한 학기 늦은 날짜를 보인다. 원래 있던 문제다. `tests/edge-cases.test.ts`: "넣을 과목 없고 판정 통과"는 일반 시험, "8학기 졸업이라고 한다"는 졸업 학기 비교만 `it.fails`(알려진 버그) | 중 | 한 번 고쳤다가 되돌림(2절 수정안 A). 고칠 때는 `auto-plan.ts`와 `critical-path.ts`를 함께 봐야 한다. 고칠 때는 학생이 직접 고른 목표 학기와 9학기 이후의 비교과 활동·이월 점수를 함께 따져야 한다. `check.graduationTerm`(`check.ts:479`)은 비교과만 있는 학기를 다닌 학기로 세지 않는다 |
| 5 | `src/lib/roadmap/wrapped.ts:60` `studentThrough` | 그 학기까지의 학생을 만들 때 성적 기록(records)만 학기로 자르고 직접 입력 과목(customRecords, K-MOOC·학점교류)은 그대로 둔다. 한성 Wrapped의 "학기 전/후 진행률"에 뒤 학기의 직접 입력 학점이 들어간다. 지금 체험 학생 8명에게는 직접 입력 과목이 없어 보이지 않음(내 정보·과목 직접 추가에서 생김) | 중 | `customRecords`도 같은 학기 목록으로 거른다(2절 수정안 B, 이번에는 보류) |
| 6 | `src/lib/roadmap/overseas.ts:135` `currentGpa`, `src/lib/compare/index.ts:256`, `src/features/grad/viewModel.ts:188` `navOf`, `src/features/roadmap/checkPanel.ts:356` `itemPlaces`, `src/features/entry/viewModel.ts:213` `bundleProblem` | 오류를 종류 구분 없이 잡아 `null`·`{}`로 넘긴다. 조합 오류(`BundleError`)가 아닌 계산 버그도 조용히 사라져 "평점 모름", "졸업 전망 없음", 과목 자리 표시 없음으로만 보인다 | 중 | 다른 곳(`check.ts:192`, `auto-plan.ts:200`)처럼 `BundleError`만 잡고 나머지는 다시 던진다. 오류 화면(`error.tsx`)이 이미 있다. 시연 전에는 위험이 있어 이번에는 목록만 |
| 7 | 남은 학기를 따로 셈: `src/lib/roadmap/regular.ts:42` `regularTerms`(수강 중 학기 제외), `src/lib/change/index.ts:305` `graduationOutlook`(수강 중 과목을 마친 학생으로 8 − 다닌 학기), `src/features/demo/data.ts:292` 비교과 할 일(`Math.max(1, 8 − 다닌 학기)`, 이번 학기 포함·최소 1), `src/features/admin/dummyStats.ts:49`(`8 − 다닌 학기`), `src/lib/roadmap/critical-path.ts:333` 학기 부담 | "남은 n학기"를 화면마다 다른 규칙으로 센다. 예: #yoon(2026-2 수강 중) 홈·로드맵은 2학기, 비교과 할 일 문장은 3학기 | 중 | `regularTerms`에 "이번 학기를 셀지" 선택을 두고 모두 그 함수를 쓴다. 비교과처럼 이번 학기도 세는 곳은 그 선택을 명시. `8`은 `NORMAL_TERMS`로 |
| 8 | 직접 적은 숫자: `src/lib/change/auto.ts:131`(학기당 21학점), `src/features/roadmap/autoPlan.ts:210`·`src/features/quickPlan/viewModel.ts:13,32`(18, [15, 18, 21]), `src/features/extracurricular/viewModel.ts:343-344`(없을 때 800·200), `src/lib/roadmap/overseas-data.ts:173`(21), `src/lib/entry/build-student.ts:34`(18), `src/lib/engine/credit-sources.ts:118`(8학기) | 학칙 값(`common.json` termCreditCap·registration·extracurricular)을 코드에 다시 적었다. 새 학번 판에서 값이 바뀌면 이 자리만 옛 값으로 남는다 | 중 | `bundle.common.termCreditCap`, `registration` 최대(`creditRulesOf`의 extendedCap), `extracurricular.target/perTermCap`, `NORMAL_TERMS`를 받아 쓴다 |
| 9 | `src/features/change/components/Change.tsx:72-78` | 대상 목록 요약을 위해 바꿀 수 있는 단위마다(약 100개) `checkChange`를 돌리고, 하나마다 `draftPlan`을 최대 3번 부른다. 학생·방식이 바뀔 때마다 다시 센다. 휴대폰에서 느려질 수 있다 | 중 | viewModel로 옮기고, 목록은 보이는 대상만·필요할 때 계산하거나 졸업 시기 없는 가벼운 판정(`assess`)으로 요약한다 |
| 10 | `supabase/migrations/` | 보안 문제 1건 | - | 세부 내용은 GitHub [보안] 이슈로만 관리한다(사용자 지시) |
| 11 | `src/data/sources/sources.json`(빌드 때 `scripts/sources-index.mts`가 만듦) | 자료 신뢰(`/sources`) 화면의 바깥 링크 두 개가 404: 스마트자기관리시스템 상세 주소 앞부분만 있는 링크(`…/program/all/view/`), 인문예술 학부 첫 화면(`…/HmnArt`, `…/HmnArt/index.do`는 열림) | 중 | 원자료의 `_source`·색인 스크립트에서 상세 링크 앞부분 대신 목록 주소를 쓰고, 학부 주소를 `index.do`로. 규칙 데이터라 근거 주소와 함께 별도 data PR |
| 12 | 긴 함수: `check.ts:187` `checkRoadmap` 306줄, `evaluate.ts:205` `evaluate` 253줄, `auto-plan.ts:193` `planOnce` 243줄, `critical-path.ts:123` `criticalPath` 237줄, `draft.ts:193` `collectTasks` 174줄, `optimize.ts:122` `optimizeRoadmapActivities` 166줄, `auto-plan.ts:439` `collectTasks` 136줄, `parse-transcript.ts:174` `parseTranscript` 128줄 | 한 함수에 여러 단계(학기별 점검·학점 출처 한도·비교과 이월·최종 판정)가 섞여 있어 고칠 때 영향 범위를 보기 어렵다 | 하 | 구조 변경이라 이번에는 목록만. `checkRoadmap`은 학기 점검 / 출처 한도 / 비교과 인정 / 최종 판정 네 함수로, `planOnce`는 정규 학기 채우기 / 자리 바꾸기 / K-MOOC / 계절학기로 |
| 13 | 쓰이지 않는 함수: `src/lib/roadmap/auto-plan.ts:623` `plannedCourseKeys`(어디서도 안 씀), `src/lib/school/server.ts:10` `createServerSchoolData`(S-1 연결 자리, 아직 부르는 곳 없음). 파일 안에서만 쓰는데 내보내는 함수 19개(`keptItems`, `toRoadmapTerms`, `isAttending`, `upcomingCalendar` 등) | 지울지 판단 필요 | 하 | 지우지 않음(지시). `plannedCourseKeys`는 지워도 되는지 팀 확인, 나머지는 내보내기만 거둘 수 있음 |
| 14 | 직접 테스트가 없는 계산 함수(호출하는 함수로 간접 확인만): `src/lib/change/auto.ts:76` `pickPlan`(홈 기준 계획을 고름), `src/lib/roadmap/check.ts:168` `termCreditCapOf`(학점이월 한도), `src/lib/roadmap/critical-path.ts:114` `graduationCalendar`(학위수여 연월), `src/lib/change/index.ts:256` `changedStudent`, `src/lib/engine/evaluate.ts:146` `remainingMajor`, `src/lib/curriculum/load.ts:255` `nearestUnitVersion` 외 43개(아래 3절) | 결론 문장에 바로 쓰는 값인데 경계값(이월 0·최대, 1·2학기 졸업, 계절학기 안만 됨)이 테스트로 고정돼 있지 않다 | 하 | `pickPlan`·`termCreditCapOf`·`graduationCalendar`부터 손으로 센 경계값 테스트 |
| 15 | `src/lib/calendar/index.ts:4` | 학사일정 파일 이름(`haksa-2026-2027.json`)을 코드에서 직접 가져온다. 새 학년도마다 코드도 고쳐야 한다 | 하 | 학사일정 폴더의 목록 파일(index)로 읽기 |
| 16 | 편입생 | 학생 값에 편입 칸이 없어 편입 인정 학점과 학사편입생 교양 면제(`docs/verified-facts.md` 98·245행)를 계산하지 않는다. 본교 기록 없이 들어오면 130학점을 다 남은 것으로 센다 | 중 | 규정 해석 필요 → GitHub [규정확인] 이슈. `tests/edge-cases.test.ts`에 it.todo |
| 17 | 7학기 트랙 변경 | `change-rules.json` 그대로 7번째 학기 재학 중이면 "충족"이다. 7학기에 신청하면 8학기부터 적용되는지(실제로 가능한지)는 학교 확인 전(`docs/verified-facts.md` "확인할 것") | 하 | 규정 해석 필요 → GitHub [규정확인] 이슈. 테스트는 지금 데이터 그대로 고정 |
| 18 | `e2e/demo-flows.e2e.ts` "5. 상담 카드 → QR 링크 열기"(팀원 작성) | 공유받은 카드 화면(`src/features/consult/components/ShareView.tsx`)은 불러오는 중에도 같은 제목을 그린다. 이 시험은 제목과 오류 문구 없음만 봐서 카드를 다 읽기 전에 통과할 수 있다. 새 `e2e/core-flow.e2e.ts`는 만료일 표시까지 기다린다 | 하 | 팀원 시험이라 고치지 않음. 같은 기다림을 더하면 된다 |

DB 호출: 학생 기록을 Supabase에서 반복문으로 여러 번 읽는 곳은 없다(`src/features/consult/remote.ts`는 동작마다 한 번). 학교 API 연결(`src/lib/school/schoolApi.ts`)도 화면마다 한 번씩 부른다. `security definer` 함수 15개는 모두 `search_path`를 비워 두었고, 운영자 함수는 `admin_assert_staff()`로 막는다.

## 2. 계산 수정안(사용자 허가를 받아 결정)

| 안 | 파일 | 바꾸는 것 | 테스트 | 결정 |
|---|---|---|---|---|
| A | `src/lib/roadmap/auto-plan.ts` `planOnce` 끝 | `verdict.graduation`: 통과이고 넣을 과목·학점 칸·계절학기가 하나도 없으면 `targetTerm` 대신 `check.graduationTerm` | `tests/edge-cases.test.ts` "8학기를 마치고 다 채웠으면…" | 적용했다가 **되돌림**. Codex 교차검증에서 회귀 두 건을 재현했다: ① 8학기 마침·비교과 700점·9학기 100점 활동 → 9학기여야 하는데 8학기로 표시 ② 6학기 마침·요건 충족·목표 9학기를 직접 고름 → 8학기로 표시. `auto-plan.ts`는 원래 상태이고 테스트는 `it.fails` |
| B | `src/lib/roadmap/wrapped.ts` 60~63행 | `studentThrough`가 `customRecords`도 그 학기까지만 남김 | (적용 시 직접 입력 과목 학생 테스트 추가) | 보류, 이슈로 |

## 3. 네 화면(교양 빙고·한성 Wrapped·휴학 타임머신·졸업장 미리보기)과 이수 현황의 숫자

체험 학생 8명, 처음 상태로 센 값. 대표 로드맵은 앱과 같은 `buildInitialRoadmap`(`src/features/demo/data.ts`, 안에서 `referenceRoadmap`)으로 만들었다. 다섯 열 모두 화면끼리 같았다. 처음 판(교차검증 전)은 비슷하게 다시 만든 로드맵으로 세어 #han을 130 = 130으로 잘못 적었다.

| 학생 | 이수 현황 이수 학점 | Wrapped 마지막 학기 뒤 학점 | 로드맵대로(이수 현황) = 졸업장 미리보기 | 홈·졸업 내비 = 휴학 타임머신(쉬기 전) | 교양 필수 묶음·영역(이수 현황 = 빙고) |
|---|---|---|---|---|---|
| #kim | 85 | 85 | 130 = 130 | 2028년 2월 = 2028년 2월 | 5/5·5 = 5/5·5 |
| #park | 68 | 68 | 130 = 130 | 2029년 2월 = 2029년 2월 | 5/5·5 = 5/5·5 |
| #lee | 17 | 17 | 130 = 130 | 2030년 2월 = 2030년 2월 | 3/5·1 = 3/5·1 |
| #han | 76 | 76 | 118 = 118 (12학점 부족) | 2028년 8월 = 2028년 8월 | 4/4·2 = 4/4·2 |
| #choi | 88 | 88 | 130 = 130 | 2028년 8월 = 2028년 8월 | 5/5·4 = 5/5·4 |

> AH(2026-12-04): 옛 체험 학생(#yoon · #seo · #cho, 팀원 기록) 줄은 공개 준비로 지웠다. 지금 체험 학생 값은 `docs/scenarios.md`에 있다.

네 화면은 이수 현황과 같은 함수(`assess`, `checkRoadmap`, `criticalPath`)를 거쳐 같은 값을 낸다. 다만 #han의 118학점과 #han·#choi의 2028년 8월은 1번(자동 배치)·3번(비교과 부족) 문제 때문에 트랙 바꾸면?의 "지금"(초안, 4학년 2학기)과 다르다. 5번(직접 입력 과목)이 있는 학생은 Wrapped 학기 전/후 진행률이 달라질 수 있다.

### 직접 테스트가 없는 `src/lib` 함수 전체

`grad/index.ts` gradFields · `extracurricular/operated.ts` parseOperated, applyOperatedLogs · `extracurricular/recruiting.ts` openRecruiting · `extracurricular/carry.ts` consecutiveTerms · `extracurricular/optimize.ts` calendarTermOf · `change/auto.ts` pickPlan · `change/index.ts` changedStudent · `calendar/ics.ts` icsUid · `calendar/alerts.ts` dayDiff, calendarLastDate · `curriculum/credit-sources.ts` sourceRule, mySemesterProgram · `curriculum/load.ts` sameCourses, matchInVersion, findUnitVersion, nearestUnitVersion · `roadmap/credit-sources.ts` nextCustomId, seasonAfter, withoutMySemester · `roadmap/draft.ts` programIdsOf, pointRecognition, fillProgramPoints · `roadmap/overseas-data.ts` variantOf, termRulesOf, setOverseasCredits, setOverseasMajorArea · `roadmap/auto-plan.ts` mergeTerms, swapOptions · `roadmap/check.ts` termCreditCapOf · `roadmap/critical-path.ts` graduationCalendar · `roadmap/place.ts` plannedTerms · `roadmap/terms.ts` recommendedPrerequisiteSource · `certifications/points.ts` loadOutsidePoints, pointGroups · `consult/signals.ts` signalKey · `engine/credit-sources.ts` imagineLimits, countsInGpa · `engine/evaluate.ts` remainingMajor, latestRecordsOf, passedCodes, hasPassed · `school/roster.ts` createRosterSource · `school/map.ts` mapSchoolEnrollments, mapSchoolExtracurricular, profileFromStudent, entriesFromStudent, extracurricularFromStudent · `school/config.ts` clientSchoolData

(테스트 파일에 이름이 한 번도 나오지 않는 함수. 다른 함수의 테스트로 간접 확인되는 것이 많다.)
