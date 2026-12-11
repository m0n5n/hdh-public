# 비교과 프로그램 목록과 배점표 넣기

`src/data/extracurricular/programs.json`은 학교 자료 네 가지를 변환 도구로 옮긴 것이다. 손으로 고치지 않고, 새 CSV를 받으면 도구를 다시 돌린다.

| 자료 | 원자료(저장소) | 만드는 곳 |
|---|---|---|
| 2026학년도 비교과 프로그램 연간 목록(325개) | `data-sources/school/비교과프로그램/2026_비교과프로그램_연간목록.csv` | `programs.json`의 `programs` |
| 스마트자기관리시스템 모집 중 목록(그날 기준) | `data-sources/school/비교과프로그램/스마트자기관리시스템_모집중_비교과_YYYY-MM-DD.csv` | `programs.json`의 `recruiting`, 이름이 같은 프로그램의 신청·운영 기간 |
| 연간 목록과 스마트자기관리시스템 상세 페이지의 매칭(선택) | `data-sources/school/비교과프로그램/연간목록_실제역량_매칭_YYYY-MM-DD.csv` | 프로그램의 실제 `competencies`, `competenciesNote`, `certified`, `grades` |
| 트랙 홈페이지 상시 프로그램(선택) | `data-sources/school/비교과프로그램/트랙_상시_비교과_YYYY-MM-DD.csv` | `programs` 끝에 붙는 트랙 프로그램(`source`가 있음) |
| 교외 비교과 배점표 | `data-sources/school/비교과프로그램/교외비교과_배점표_YYYY-MM-DD.csv` | `outside-points.json` |
| 스마트자기관리시스템 전체 목록 상세(운영 기록) | `data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json` + 실제역량 매칭 CSV | `operated.json`(아래 8) |

`competencies`(핵심역량 6가지)와 `talent`(한성인재인증 영역 기준)는 학교 안내 그대로 손으로 둔 값이고, 도구는 이 둘을 건드리지 않는다. 한성인재인증 영역별 지정 프로그램과 교과 조건은 `src/data/extracurricular/talent-programs.json`(가이드북 p.11~13을 손으로 옮김)에 있다.

## 1. 다시 돌리기

```
# 연간 목록 + 모집 목록 + 실제역량 매칭 + 트랙 상시 → programs.json (먼저 요약만 보고, 괜찮으면 --write)
node --experimental-strip-types scripts/extracurricular/import-annual.mts data-sources/school/비교과프로그램/2026_비교과프로그램_연간목록.csv data-sources/school/비교과프로그램/스마트자기관리시스템_모집중_비교과_2026-11-26.csv data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv --track=data-sources/school/비교과프로그램/트랙_상시_비교과_2026-11-26.csv
node --experimental-strip-types scripts/extracurricular/import-annual.mts <연간목록.csv> <모집중_YYYY-MM-DD.csv> <실제역량_매칭.csv> --track=<트랙_상시.csv> --write

# 배점표 → outside-points.json
node --experimental-strip-types scripts/extracurricular/import-points.mts data-sources/school/비교과프로그램/교외비교과_배점표_2025-12-02.csv --write

# 회차 수·운영 기간·핵심역량 지수 → sessions.json (비교과 포인트 최적 조합의 시간 비용, programs.json을 다시 만든 뒤에 돌린다)
node --experimental-strip-types scripts/extracurricular/import-sessions.mts data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json --write

# 운영 기록(2025·2026학년도 실제 운영 프로그램) → operated.json (programs.json을 다시 만든 뒤에 돌린다)
node --experimental-strip-types scripts/extracurricular/import-operated.mts data-sources/school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json data-sources/school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv --write

npm test
```

- 모집 목록 파일 이름에 기준 날짜(YYYY-MM-DD)를 넣는다. 그 날짜가 `updatedAt`, `recruiting.asOf`, 프로그램의 `asOf`가 되고 화면에 "2026.11.26 기준"으로 보인다.
- 요약의 "역량 추정"은 모집 목록에도 매칭 CSV에도 역량이 없는 연간 목록 프로그램 수다(2026-11-27 기준 49개 = 못 찾음 47 + 역량 지수 0 두 개). "매칭 CSV로 바꾼 역량"은 2026 운영분 164개, 전년도(2025) 운영분 100개.
- 요약에 연간 목록과 이름이 맞지 않은 모집 프로그램, 트랙에 이어진 프로그램, 운영부서·이름이 겹치는 줄이 나온다. 이름이 맞지 않은 모집 프로그램은 "지금 모집 중"에만 보이고 맞춤 추천·계획에는 들어가지 않는다.
- 엑셀에서 "CSV UTF-8"로 저장한다. 그냥 "CSV"(CP949)로 저장해도 읽는다.
- `sessions.json`: 매칭 CSV의 스마트자기관리시스템번호(빈칸으로 여러 개)마다 상세 자료의 회차 수(`sessions`)와 운영 기간(`operate`)을 붙인다. 대표 회차 수는 운영이 가장 늦게 시작한 운영분의 값이다. 2026-11-27 기준 336개 가운데 회차 수 278개, 역량 지수 276개. 회차 수가 없는 프로그램은 최적 조합에서 1회로 보고 "회차 정보 없음"을 보인다. 핵심역량 지수(%)는 역량별 포인트를 어림할 때 쓴다(학교가 나누는 방식은 확인 필요).
- `tests/extracurricular-real.test.ts`가 저장소의 CSV를 다시 변환해 JSON과 같은지 본다. CSV만 바꾸고 `--write`를 잊으면 테스트가 실패한다.

### CSV 머리글

| 파일 | 머리글 |
|---|---|
| 연간 목록 | 영역, 운영부서, 프로그램명, 중분류, 학기, 포인트, 기타 |
| 모집 목록 | 프로그램번호, 프로그램명, 운영부서, 상태(기준일), 비교과포인트, 신청단위, 세부과정, 신청기간, 운영기간, 핵심역량, 분류, 인재인증, 상세주소 (상태·세부과정은 읽지 않음) |
| 실제역량 매칭 | 운영부서, 프로그램명, 실제핵심역량, 기준연도, 인재인증(시스템), 학년(시스템), 맞춘방법 (그 밖의 칸은 읽지 않음) |
| 트랙 상시 | 단위(단위 id), 운영부서, 프로그램명, 중분류, 학기, 포인트, 포인트기준, 내용, 출처, 메모 |
| 배점표 | 구분, 유형, 분류, 등급·조건, 포인트, 비고 |

## 2. 바꾸는 규칙

추정한 규칙의 까닭은 `docs/decisions.md` 26.

| 칸 | 어디서 | 규칙 |
|---|---|---|
| `id` | 운영부서 + 프로그램명 | "p26-" + sha1 앞 8자리. 다시 돌려도 같다. 운영부서·이름이 같은 둘째 줄은 "-2" |
| `type` | 중분류 | 가운뎃점(·)을 앱 표기(ㆍ)로. 7가지가 아니면 검사에서 멈춘다 |
| `offered` | 학기 | 1학기 [1], 2학기 [2], 1,2학기 [1,2], 하계방학 [1], 동계방학 [2], 하계/동계방학 [1,2], 미정·상시 [1,2](`_unverified: offered`) |
| `points`, `pointsNote` | 포인트 | 숫자 하나면 그 값. 범위(10~50)면 최솟값과 `pointsNote: "10~50"` |
| `department`, `area`, `note` | 운영부서, 영역, 기타 | 그대로 |
| `competencies` | 모집 목록 > 매칭 CSV > 추정 | 이름이 같은 모집 프로그램이 있으면 그 역량. 없으면 매칭 CSV(운영부서 + 프로그램명, 같은 줄이 여럿이면 순서대로)에서 맞춘방법이 "못 찾음"으로 시작하지 않고 실제핵심역량이 있는 줄의 역량. 그래도 없으면 이름·유형·영역으로 추정(`_unverified: competencies`) |
| `competenciesNote` | 매칭 CSV 기준연도·맞춘방법 | 기준연도 2025(전년도 운영분) → "2025학년도 운영분 기준", 맞춘방법에 "비슷한 이름"·"다른 학기 운영분" → "같은 프로그램의 다른 운영분 기준". 화면 추천 카드에 작은 글씨로. 모집 목록 값을 쓰면 지운다 |
| `certified` | 모집 목록 > 매칭 CSV | 모집 목록의 인재인증, 없으면 매칭 CSV의 인재인증(시스템)이 Y일 때 `true` |
| `units` | 프로그램명 | 앱 단위 이름(예: 경제금융투자트랙)이나 핵심 이름 + "트랙"·"학과"가 들어 있으면 그 단위. 그다음 학부 이름(예: 컴퓨터공학부 → 그 학부 트랙 모두, `directory.json`)과 별칭(경제학과 → 기업ㆍ경제분석·경제금융투자, 융합보안 → 융합보안학과, 무용전공, 영어영문학, 역사전공·역사트랙, BA트랙)으로 더 잇고 `_unverified: units`(HDH 추정). 그 묶음의 단위가 이름으로 이미 이어졌으면 더하지 않는다 |
| `keywords` | 프로그램명 | 단위 키워드와 직무 낱말 가운데 이름에 그대로 든 것 |
| `grades` | 매칭 CSV 학년(시스템) > 기타 | 학년(시스템)이 "전체 학년"만이 아니면 그 범위(여럿이면 가장 넓게, "4학년이상"은 4학년)로 바꾸고 확인 필요를 뗀다. 없으면 기타 칸: 신입생 1학년, 고학년 3~4학년(`_unverified: grades`), 그 밖은 1~4학년 |
| 트랙 상시 프로그램 | 트랙 상시 CSV | 영역 전공역량강화, 단위는 그 트랙, 학기 "상시" → [1,2]. 역량은 추정, 유형은 HDH가 정함(`_unverified: competencies, type, offered`). 메모에 "내용이 같음"이 있으면 `copied`(경제금융투자트랙). 시간 구간 포인트는 `points`가 0보다 큰 가장 낮은 값, `pointsNote`가 범위, 구간은 `note`. 포인트가 없는 프로그램(융합보안학과 진로탐색 워크숍)은 넣지 않는다 |
| `repeatable` | 중분류, 이름 | 상담·검사와 학습(법) 컨설팅만 `true` |
| `international` | 기타, 이름 | 기타가 외국인유학생이거나 이름에 "유학생" → 추천·자동 계획·모집 목록에서 뺀다 |
| `applyPeriod`, `runPeriod`, `certified`, `url`, `asOf` | 모집 목록 | 이름이 같은 프로그램에만 |

모집 목록과 연간 목록의 이름은 앞의 [말머리], "2026학년도 2학기"·"26-2"·"2026-동계" 같은 연도·학기, 띄어쓰기와 기호를 떼고 비교한다. 같은 이름이 여럿이면 방학(동계·하계)·학기가 맞는 것을 고른다.

## 3. 화면에서 쓰는 곳

| 화면 칸 | 계산 | 화면 값 |
|---|---|---|
| 지금 모집 중 | `lib/extracurricular/recruiting.ts`(오늘 날짜는 인자, 마감일 당일까지 신청 가능) | `buildRecruitingViewModel(today)` |
| 맞춤 비교과 추천, 학기별 계획 | `recommend.ts`, `plan.ts`, `carry.ts`(8학기 차 400) | `buildActivitiesViewModel` |
| 한성인재인증, 한성도전장학금 | `talent.ts`(지정 프로그램 이름 맞추기 `programCoreName`·`matchDesignated`) | `buildTalentViewModel` |
| 자격증 포인트, 어학 표 | `lib/certifications/points.ts` | `buildCertificationsViewModel` |
| 대외활동 | 배점표의 공모전·대회와 기타 활동 | `buildOutsideViewModel` |
| 비교과 포인트 6칸(맨 위) | `operated.ts` pointSummary(carry.ts) | `buildPointSummaryViewModel`(operatedViewModel.ts) |
| 내가 한 활동 기록하기, 지난 운영 기록 | `operated.ts` searchOperated·recordOperated | `buildOperatedSearchViewModel`, `buildMyActivitiesViewModel` |

대외활동 목록 데이터는 아직 없다. 사설 공모전 모음 사이트는 긁어 오지 않는다. 학교·주최 기관이 공지한 활동을 넣게 되면 `outside-points.json`의 공모전·대회 줄(국제·전국·시도 단위 × 대상·입상·입선·참가)로 포인트를 셈하는 형식에 맞춘다.

## 4. 추천 점수 규칙(바꾸려면 팀 합의)

`src/lib/extracurricular/recommend.ts`의 `SCORE`에 모여 있다. 결정 이유는 `docs/decisions.md` 21.

| 조건 | 점수 |
|---|---|
| 내 트랙·학과·부전공·마이크로디그리와 이어짐(`units`) | 5 |
| 전공 키워드와 겹침 | 하나에 2, 최대 4 |
| 희망 직무와 겹침 | 처음 3, 하나 더 겹칠 때마다 1, 최대 5 |
| 가장 적게 쌓은 역량 두 개를 채움 | 하나에 2 |

목록이 바뀌면 가상 학생의 기대값(`tests/extracurricular.test.ts`의 1위 프로그램, 초안)이 달라진다. `docs/scenarios.md`의 "맞춤 비교과" 표를 새 목록으로 손으로 다시 계산해 기대값을 고치고, 근거를 PR에 적는다. 가상 학생의 `completedPrograms`가 목록에서 사라지면 검사가 실패한다.

## 5. 포인트 규정(반영됨)

`common.json`의 `extracurricular`: 학기 한도 `perTermCap` 200, 8학기 차(`finalTermFrom` 8)부터 `finalTermCap` 400, 이월 `carryOverCap` 200, 졸업예정자 활동 마감 `graduatingDeadline`(1학기 졸업 07-10, 2학기 졸업 01-10). 셈은 `src/lib/extracurricular/carry.ts`. 근거는 `data-sources/school/비교과프로그램/비교과_포인트_규정_2026.md`와 `docs/verified-facts.md`.

## 6. 확인할 것

`docs/verified-facts.md`의 "확인할 것"에 있다: 추정한 역량 49개, 한성인재인증 지정 프로그램 이름 맞추기, 학부·학과 이름으로 이은 단위, 트랙 상시 프로그램의 유형·학기, repeatable 범위, TOPIK 배점 원문, 교환학생 학기 규정.

## 7. 한성인재인증 세는 법

`talent-programs.json`의 영역별 지정 프로그램(창의융합 15, 공동체 15, 글로벌 12) 가운데 학생이 마친 프로그램과 이름이 맞는 **서로 다른** 프로그램 수를 센다. 이름은 [말머리]·(괄호)·연도·학년도·학기·차수·회차·방학 이름·띄어쓰기·기호를 뗀 핵심 이름으로 맞추고, 같지 않으면 지정 이름을 품은 것 가운데 가장 긴 것(예: "2026 사회봉사단 H.U.V" → 사회봉사단, "독서클럽 발표대회"는 독서클럽이 아님). 방청·관람·참관·평가단은 세지 않는다. 영역 포인트는 그 영역 두 역량 포인트의 합이다. 교양 기준 교과목, 캡스톤디자인 또는 종합설계, 평균 평점 3.0 이상은 계산하지 않고 화면에 안내 문구로 보인다.

## 8. 운영 기록(kind: operated, K-2)

연간 목록(`programs.json`)은 학교가 미리 낸 계획이라 실제로 운영된 프로그램 다수가 없다(예: 2026-1 취업멘토링, 전공설계지도(AA) 상담, Python 활용 실무교육). 스마트자기관리시스템 전체 목록(신청 시작 2025-02 이후 1,110개)의 2025·2026학년도 1,079개(2025 588, 2026 491)를 `src/data/extracurricular/operated.json`에 "운영 기록"으로 둔다. `scripts/extracurricular/import-operated.mts`가 만들고, `tests/operated.test.ts`가 원자료를 다시 바꿔 파일과 같은지 본다.

| 칸 | 규칙 |
|---|---|
| `id`, `no` | "op-" + 스마트자기관리시스템 번호. 상세 주소는 `detailUrl` + 번호 |
| `year` | 제목의 2026·26-·'26 → 2026, 2025·25-·'25 → 2025, 없으면 운영 시작일(없으면 신청 시작일)의 학년도(3월~다음 해 2월). C-2 전체 역량 CSV와 같은 규칙 |
| `semester` | 제목의 "1학기"·"-1"·"_1"·하계·여름 → 1, "2학기"·"-2"·"_2"·동계·겨울 → 2, 없으면 운영 시작일의 달력 학기. 달력 학기의 해가 학년도보다 앞이면 1, 뒤면 2(확인 필요) |
| `points`, `pointsOptions` | 숫자 하나면 `points`(982개). "10/30"처럼 여러 값이면 `points: null`, `pointsOptions`(70개, 기록할 때 학생이 고른다). 빈칸이면 기록할 수 없다(27개) |
| `department`, `category`, `area`, `type` | 운영부서(세부 부서 칸 먼저), 분류 그대로, 분류 앞쪽, 뒤쪽이 앱 유형 7가지면 `type` |
| `certified`, `target`, `grades`, `gradeRange`, `sessions` | 인재인증, 모집 대상, 학년/성별 그대로, 학년 범위(전체 학년이면 없음), 회차 수 |
| `competencies`, `weights` | 핵심역량 지수(c1~c6)가 0보다 큰 역량과 지수 그대로. 지수 합이 포인트와 다른 프로그램이 220개라 역량별 포인트로 쓰지 않는다(기록해도 `competencyPoints`는 그대로) |
| `programIds` | 실제역량 매칭 CSV의 스마트자기관리시스템번호에 이 번호가 있으면 그 줄의 연간 목록 id(import-annual의 idOf, 같은 이름 둘째 줄은 -2). 2026-11-27 기준 323개가 연간 목록 278개와 이어진다. 운영 기록은 추천·자동 계획에 넣지 않으므로 같은 프로그램이 두 번 생기지 않는다 |
| `recurring` | 설문조사(K-NSSE·교수-학습과정), 진단검사, 폭력예방·생명존중·장애인식개선·미디어중독 예방교육, 간부봉사, 동아리 박람회 가운데 연도·학기·대상(재학생·대학생·학부생)을 뗀 핵심 이름이 2025·2026학년도 모두 운영된 것만(21개). 교수-학습과정 설문·K-CESA·온라인 장애인식개선은 2025에만 있어 달지 않았다 |
| `international` | 제목에 유학생, 대상에 외국인 유학생 |

기록하기(`recordOperated`, 지금 학기는 인자): 이번 학기 운영분은 `currentTermPoints`에 더하고 학기 한도(carry.ts)로 다시 센 인정분의 차이만 `extracurricularPoints`에 더한다. 지난 학기 운영분은 그대로 더한다. 연간 목록 학년도(2026) 운영분이면 이어진 연간 목록 id를 `completedPrograms`에 넣어 맞춤 추천에서 뺀다. 이미 기록함·앞으로의 학기·입학 전 학년도·포인트 없음은 넣지 않는다. 한성인재인증 지정 프로그램 맞추기에는 기록한 운영 기록 이름도 쓴다. 체험 모드의 기록은 그 화면(브라우저 메모리)에만 있다.

6칸 요약(`pointSummary`): 이번 학기 취득 = `currentTermPoints`, 지난 학기 이월 = `carryOverPoints`(이월 한도까지), 다음 학기 이월·소멸 = 이번 학기 한 줄을 carry.ts로 센 값, 졸업 인정 = `extracurricularPoints`, 전체 누적 = 졸업 인정 + 다음 학기 이월 + 소멸. 소멸이 있거나 학기별 계획(대표 로드맵)에서 사라지는 포인트가 있으면 주의 칩을 단다.
