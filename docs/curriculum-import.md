# 실제 교육과정표 넣기

`src/data/curriculum`의 트랙·학과 과목표는 학교 홈페이지 "교육과정소개" 표를 CSV 변환 도구로 넣은 것이다(2026-11-26, 원자료는 `data-sources/school/교육과정표`, 변환용 CSV는 `data-sources/curriculum/변환용_CSV`). 새 단위를 넣거나 표가 바뀌면 손으로 JSON을 고치지 말고 같은 방법으로 넣는다. 한 사람이 넣고, 다른 한 사람이 원자료와 대조한다.

## 1. 표 만들기

1. 학교 홈페이지의 학부(과)·트랙 교육과정표(학번별)를 연다. 주소를 적어 둔다.
2. `docs/templates/curriculum-template.csv`를 엑셀로 열어 머리글 줄만 남기고 예시 줄을 지운다.
3. 한 줄에 한 과목씩 적는다.

| 칸 | 적는 법 | 예 |
|---|---|---|
| 단위ID | 영문 소문자·숫자·`-`. 한 번 정하면 바꾸지 않는다 | `track-econ-fin` |
| 단위이름 | 화면에 보일 이름 | 경제금융투자트랙 |
| 종류 | 트랙, 학과, 부전공, 마이크로디그리(또는 track, department, minor, md) | 트랙 |
| 소속 | 모집단위(학부·학과) | 사회과학부 |
| 단과대학 | 창의융합대학처럼 규칙이 다른 경우만. 아니면 비운다 | |
| 적용학번시작 / 적용학번끝 | 이 표가 적용되는 입학 연도. 끝이 없으면 비운다 | 2023 / 2025 |
| 과목코드 | 학교 과목 코드 그대로 | R09F101 |
| 과목명, 학점 | 교육과정표 그대로 | 거시경제학, 3 |
| 이수구분 | 전공기초·전공필수·전공선택(또는 전기·전필·전선) | 전필 |
| 개설학기 | 1, 2, 1·2 | 2 |
| 선수과목 | 먼저 들어야 하는 과목 코드. 여러 개면 `;`로 | CTS9013 |
| 출처 | 교육과정표 주소. 단위마다 한 번만 적어도 된다 | https://... |

- 같은 단위의 학번 판(예: 2023~2025, 2026~)을 모두 한 파일에 넣는다. 도구는 넣은 단위의 파일을 통째로 새로 쓴다.
- 같은 과목이 여러 단위에 나오면 과목명·학점·개설학기를 똑같이 적는다(이수구분은 단위마다 다를 수 있다).
- 엑셀에서 "CSV UTF-8(쉼표로 분리)"로 저장한다. 그냥 "CSV"로 저장해도 읽는다.

## 2. 넣기

```
node --experimental-strip-types scripts/curriculum-csv.mts 경제금융투자트랙.csv
```

기대 결과: `과목 ○개(사전 전체), 단위 1개: track-econ-fin(판 2개)`와 "바뀔 내용만 확인했다". 틀린 곳이 있으면 줄 번호와 함께 모두 나온다. 고친 뒤 다시 돌린다.

```
node --experimental-strip-types scripts/curriculum-csv.mts 경제금융투자트랙.csv --write
npm test
```

`--write`는 `catalog.json`(새 과목은 뒤에 붙이고, 바뀐 과목은 "주의"로 알려 줌), `units/<단위ID>.json`, `units/index.ts`를 쓴다. 파일에 사람이 적어 둔 `_note`, `_unverified`, `sampleOnly`는 남는다. 적용 학번이 같은 판에 적어 둔 트랙 선택 조건(`entryConditions`)과 운영 학년도(`operatingYears`)도 남는다(적용 학번이 달라진 판의 것은 다시 확인해서 적는다).

단위 고르기 화면의 단과대학·학부 묶음과 "아직 지원하지 않는 트랙·학과" 목록은 `data-sources/school/교육과정표/전체_단위목록.csv`에서 만든다. 새 단위를 넣었으면 그 줄의 변환용ID 칸을 채우고 다시 만든다.

```
node --experimental-strip-types scripts/curriculum-directory.mts --write
```

넣은 뒤에 손으로 할 일:

- 원자료(학교 표를 옮긴 CSV)는 `data-sources/school/교육과정표`, 변환용 CSV는 `data-sources/curriculum/변환용_CSV`에 두고 `data-sources/README.md`에 출처 주소와 CSV를 만들 때 정한 것을 적는다. PDF·이미지는 커밋하지 않는다.
- 단위 파일의 `_note`를 출처 설명으로 고치고, 확인하지 못한 것(적용 학번 등)을 `_unverified`에 적는다. 전체 목록을 넣었으면 `sampleOnly`를 뗀다.
- 더는 쓰이지 않는 옛 과목을 `catalog.json`에서 지운다(도구는 CSV에 없는 과목을 지우지 않는다).
- 학교 자료에 적용 학번이 없으면 `docs/decisions.md` 22처럼 가정을 문서와 화면에 밝힌다.
- 마이크로디그리는 이 도구가 아니라 `scripts/curriculum-md.mts`로 넣는다(아래 "마이크로디그리 넣기"). 확인되는 과목코드만 `courses`에 넣고, 나머지는 `uncodedCourses`(이름)에 둔다. 과목코드를 지어내지 않는다.

## 개설 학기를 시간표와 대조하기

과목표의 학년·학기는 "언제 듣는 과목인지"이고 실제로 열리는지는 학기마다 다르다. 학교 시간표 조회(https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp , 로그인 없이 공개)에서 모은 과목별 개설 학기 CSV로 `catalog.json`에 최근 개설 정보(`recentOffering`)를 넣는다. 손으로 고치지 않는다.

```
node --experimental-strip-types scripts/curriculum-timetable.mts            # 미리보기
node --experimental-strip-types scripts/curriculum-timetable.mts --write    # catalog.json에 씀
npm test
```

기대 결과(2026-11-27, 마이크로디그리 29개 과정을 넣은 뒤): `과목표의 과목 1172개를 대조했다`, `2026년 시간표와 같음 1058, 개설 학기를 더함 0, 2026년 미개설 84, 2025~2026 시간표에 없음 25, 계절학기만 5`. 처음 돌렸을 때는 거시경제학의 개설 학기를 1 → 1·2로 더했다.

도구가 하는 일:

- 대조하는 과목: `units/*.json` 과목표에 있는 과목 가운데 옛 과목(`retired`)이 아닌 것. 교양 과목(마이크로디그리에만 들어 있는 GEN 과목 등)은 `scripts/liberal-import.mts`가 옛 과목 여부를 정하므로 대조하지 않는다. 트랙기초처럼 전공 과목표에도 있는 과목은 대조한다.
- CSV의 마지막 해(지금은 2026)에 정규학기로 열렸으면 `recentOffering`을 지우고, 그 해에 열린 학기가 `offered`에 없으면 더한다(빼지는 않는다).
- 마지막 해에 열리지 않았으면 `not-latest-year`(마지막 개설 학기), 계절학기에만 열렸으면 `seasonal-only`, CSV 어디에도 없으면 `not-in-timetable`.
- `offered`는 학교 과목표 값이라 열리지 않았다고 지우지 않는다. 화면(과목 칩, 로드맵 과목 고르기)에 "2026년에 열리지 않았어요" 또는 "최근 2년 동안 열리지 않았어요. 학부에 확인해요"를 붙이고, 로드맵 점검은 막지 않고 주의로만 알린다. 초안은 고를 여지가 있는 전공선택에서 이런 과목을 뒤로 미룬다(미루면 졸업이 늦어질 때는 미루지 않는다).

다음 학기 시간표가 나오면: `data-sources/school/시간표/과목별_개설학기_2025-2026.csv`와 같은 모양(첫 칸 과목코드, 학기 칸 `2027-1`처럼, 열린 학기에 O)으로 새 CSV를 만들어 `data-sources/school/시간표/`에 두고 그 파일을 인자로 다시 돌린다. 마지막 해가 바뀌어 문장의 연도도 바뀐다.

`curriculum-csv.mts`로 과목표를 다시 넣으면 `offered`가 과목표 값으로 돌아갈 수 있다(`recentOffering`은 남는다). 과목표를 다시 넣은 뒤에는 이 도구도 다시 돌린다. 거시경제학은 변환용 CSV(`data-sources/curriculum/변환용_CSV`)도 1·2학기로 고쳐 두었다.

## 마이크로디그리 넣기

학교 Micro Degree과정 안내(https://www.hansung.ac.kr/hansung/6215/subview.do)는 과정 이름·유형·과목명만 있다. 시간표 과목코드를 과목명으로 붙인 표(`data-sources/school/시간표/마이크로디그리_과목코드_2026.csv`)를 도구로 넣는다.

```
node --experimental-strip-types scripts/curriculum-md.mts            # 미리보기
node --experimental-strip-types scripts/curriculum-md.mts --write    # units/md-*.json, catalog.json, units/index.ts
node --experimental-strip-types scripts/curriculum-timetable.mts --write
npm test
```

기대 결과(2026-11-27): `과정 29개(과목코드를 모두 찾은 과정 14개), 과목 사전에 더할 과목 23개`(한 번 넣은 뒤에는 0개). 9학점을 채울 만큼 과목코드를 찾지 못한 과정은 "주의"로 나온다(11개).

- 과정 이름 → 단위 ID는 도구의 `MD_IDS`에 있다. 새 과정이 생기면 한 줄 더한다. ID는 한 번 정하면 바꾸지 않는다.
- 과목코드 칸이 빈 과목(시간표에 없음, "같은 이름 과목코드 여럿")은 고르지 않고 `uncodedCourses`(이름)에 둔다. 같은 이름 과목코드가 여럿인 과목은 후보 코드를 `_unverified`에 적는다.
- 유형(유형1 융합형·현장연계형·대학공동형, 유형2 현장심화형), 이수 인정 9학점, 안내의 이수구분은 단위의 `md`에 쓴다. 단위 고르기는 이 유형으로 묶는다.
- 과목 사전에 없던 과목(MD전선 과목 등)은 시간표의 과목명·학점·개설 학기로 더한다. 여름학기는 1학기, 겨울학기는 2학기로 본다.
- 단위 파일에 사람이 고친 이름·소속·키워드·`_note`·`_unverified`는 남는다. AI 활용(`md-ai`)과 개인정보보호 실무(`md-privacy`)는 전에 넣은 과목과 메모가 그대로다.
- 새 학년도 과정표가 나오면 같은 모양의 CSV(`MD과정, 유형, 과목명(학교 페이지), 과목코드, 시간표 과목명, 학점, 개설학기(2025~2026), 이수구분(시간표), 비고`)를 만들어 인자로 준다.

## 수업계획서 선수과목 넣기(권장)

학교 과목표에는 선수과목이 없다. 수업계획서의 "선수과목" 칸(교수가 적은 권장 사항)을 모은 표(`data-sources/school/시간표/선수과목_수업계획서_2026.csv`)를 도구로 넣는다. 손으로 넣지 않는다.

```
node --experimental-strip-types scripts/curriculum-prereq.mts            # 미리보기
node --experimental-strip-types scripts/curriculum-prereq.mts --write    # units/*.json의 prerequisites, catalog.json의 syllabusPrerequisite
npm test
```

기대 결과(2026-11-27): `수업계획서 1112과목: 없음 638, 과목 찾음 281, 일부만 찾음 42, 글로만 있음 133, 비어 있음 18`, `권장 선수과목으로 쓸 줄 248과목, 출처 syllabus-2026`, `넣을 선수과목 466건, 단위 65개`(과목→선수과목 쌍. 단위 파일에는 과목별로 묶여 356건), `순환이라 뺀 과목: dept-design-5182: T030116, T030107`.

- "과목 찾음"이고 찾은 곳이 모두 "같은 전공"인 줄만, 단위의 학번 판에 과목과 선수과목이 둘 다 있을 때만 넣는다. 서로를(돌고 돌아) 선수과목으로 적은 과목은 그 판에서 뺀다.
- 넣은 선수과목에는 `source`(수업계획서 학기의 해, 예: `syllabus-2026`)가 붙는다. `source`가 없는 선수과목(학교 과목표, `curriculum-csv.mts`의 선수과목 칸)은 공식 규칙으로 보고 점검이 막는다. `source`가 있는 것은 막지 않고 안내만 한다.
- "글로만 있음", "일부만 찾음", "과목 찾음"의 원문은 과목 사전의 `syllabusPrerequisite`에 둔다. 과목 자세히 보기에 원문 그대로 보인다.
- 다시 돌리면 수업계획서로 넣은 것(`source`가 `syllabus-`로 시작)을 모두 지우고 새로 넣는다. `curriculum-csv.mts`로 과목표를 다시 넣어도 `source`가 있는 선수과목은 남는다(과목이 빠진 판에서는 빠진다).
- 다음 학기 수업계획서를 모으면 같은 모양의 CSV로 다시 돌린다(해가 바뀌면 `source`도 `syllabus-2027`처럼 바뀐다).

## 교양 넣기

교양 과목(`catalog.json`의 GEN·REQ·CC… 과목)과 학번별 교양 요건(`common.json`의 `liberalArtsCredits`, `liberalRules`)은 `scripts/liberal-import.mts`로 넣는다. 손으로 고치지 않는다(`tests/liberal-import.test.ts`가 원자료를 도구로 옮긴 결과와 같은지 확인한다).

원자료(`data-sources/README.md` "교양"):

- `data-sources/school/교양/교양_학번별_이수요건_2026-11-27.json`: 학번별 판, 교양필수 묶음과 인정 과목코드, 영역 규칙, 예외
- `data-sources/school/교양/교양과목_2016-2026_이력.csv`, `hdh_liberal_timetable_2016_2026.json`: 2016~2026 개설 기록(옛 과목, 학기별 영역)
- `data-sources/school/교육과정표/교양교과목_영역포함_2026-11-27.csv`: 지금 개설 과목과 영역

```
npm run liberal:import                     # 미리보기: 과목 수, 판별 교양 학점, 주의할 과목
npm run liberal:import -- 2026-11-27 --write   # 쓰기. 날짜를 주면 common.json의 updatedAt(규칙 갱신일)도 바꾼다
npm test
```

기대 결과: `교양 과목 979개(지금 개설 276, 옛 과목 703)`, `common.json 판: common-2016(교양 24), common-2017(교양 22), common-2019(교양 28), common-2024(교양 31)`. "주의"로 넣지 못한 과목(학점이 1~4가 아님)과 전공 과목표 값을 그대로 둔 트랙기초 과목이 나온다.

도구가 하는 일:

- `catalog.json`: 가상 교양(GE…)·일반선택 예시(FR…)와 지난번에 넣은 교양 과목을 지우고 새로 넣는다. 전공 과목은 그대로 둔다. 옛 과목은 `retired`, `lastOffered`, 학기별 영역은 `liberalAreas`.
- `common.json`: 이수요건 JSON의 판(16 / 17~18 / 19~23 / 24 이후)마다 판을 하나씩 쓴다. 졸업학점·비교과 같은 교양이 아닌 값은 그 학번을 덮던 기존 판에서 가져오고, 판의 `_unverified`·`_note`는 지운다(교양이 아닌 확인 필요 사항은 이 파일 말고 `docs/verified-facts.md`에 적는다). 15학번 이전 판은 앱 대상이 아니라 넣지 않는다.
- 새 학년도 교양 교육과정이 나오면: 이수요건 JSON에 판을 더하고(앞 판의 `years.to`를 닫는다), 시간표 개설 기록을 새로 받은 뒤 도구를 다시 돌린다.

과목표가 바뀌면 `npm test`에서 시나리오 테스트(김상상 등)가 깨질 수 있다. 가상 학생이 바뀌기 전 과목으로 들은 기록을 갖고 있기 때문이다. 그 단위를 쓰는 가상 학생의 기록을 새 과목 코드로 바꾸고(개설 학기에 맞춘다), 기대값을 손으로 다시 계산해 `docs/scenarios.md`와 테스트를 함께 고친다(기대값을 엔진 결과에 맞춰 고치지 않는다. 손 계산과 엔진 결과가 다르면 멈추고 차이를 팀에 보여 준다).

선수과목·학번별 판·대체 과목의 계산 규칙 테스트는 예시 교육과정(`tests/sample`)으로 돌리므로 실제 과목표가 바뀌어도 깨지지 않는다.

## 수업 스타일(수업계획서 요약)

학교 [시간표 및 강의계획서조회](https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp)(로그인 없이 공개)의 수업계획서를 과목별로 요약한 CSV(`data-sources/school/수업스타일/수업스타일_과목별_2026.csv`, 칸 뜻과 태그 기준은 같은 폴더 `README.md`)를 수업 스타일 데이터로 바꾼다. `catalog.json`은 고치지 않고 따로 `src/data/curriculum/course-style.json`을 쓴다.

```
node --experimental-strip-types scripts/course-style.mts            # 미리보기
node --experimental-strip-types scripts/course-style.mts --write    # src/data/curriculum/course-style.json
```

기대 결과(2026-11-27): `과목 1290개(교과목 사전 2134개 가운데), 사전에 없어 뺀 과목 116개, 학기 2026-1·2026-2`, `평가 비율 평균 합이 100이 아닌 과목 52개(값은 그대로)`.

- 교과목 사전에 있는 과목만 넣는다. 평가 비율·역량·태그는 CSV 값 그대로이고, 평가 비율 평균의 합이 100이 아닌 과목은 값을 고치지 않고 `warnings`에 적는다.
- 수업계획서에 칸을 적지 않은 과목(발표·태도·역량이 비어 있음)은 `null`로 둔다. 지어내지 않는다.
- 교수 이름·연락처·수강 대상 글은 넣지 않는다. 화면은 과목 단위 값만 쓰고, 보여 주는 곳마다 "수업계획서 기준(2026), 분반마다 다를 수 있어요"를 붙인다.
- README에 없는 태그·수업 방식·교수법이 나오면 도구가 멈춘다. 학교 기준을 확인한 뒤 도구의 표(`TAGS`, `METHODS`, `PEDAGOGY`, `DELIVERY`)와 `src/lib/curriculum/style.ts`의 목록에 함께 더한다.

다음 학기 수업계획서가 나오면: 같은 모양의 CSV를 다시 모아(만든 스크립트는 `학교자료_추가/만든_스크립트/style.py`) `data-sources/school/수업스타일/`에 새 이름으로 두고, 인자와 수집한 날을 주어 다시 돌린다.

```
node --experimental-strip-types scripts/course-style.mts data-sources/school/수업스타일/수업스타일_과목별_2027.csv --collected=2027-08-20 --write
npm test
```

`tests/course-style.test.ts`의 "원자료 CSV를 도구로 돌린 결과와 같다"는 기본 CSV와 수집한 날을 쓰므로, 새 자료로 바꾸면 `DEFAULT_CSV`·`DEFAULT_COLLECTED`도 함께 바꾼다.

## 외부사이버 과목과 상상더학기 개설 기록

학교 시간표 CSV(`data-sources/school/시간표/시간표_개설과목_2025-2026.csv`)에서 개설전공 U121(한양사이버)·U122(KCU) 과목을 교과목 사전에 넣고, 과목 이름에 "(상상더학기)"가 붙은 과목을 `src/data/rules/imagine-summer-offerings.json`에 쓴다. catalog의 외부사이버 과목은 손으로 고치지 않는다.

```
node --experimental-strip-types scripts/credit-sources-import.mts            # 바뀔 내용만
node --experimental-strip-types scripts/credit-sources-import.mts --write    # 파일에 씀
```

성적표로만 확인한 과목(U121017 등)과 코드가 겹치면 한 줄로 합친다. `scripts/liberal-import.mts`는 이 도구가 넣은 과목(출처 "학교 시간표 조회 외부사이버")을 지우지 않는다. 과목을 바꾼 뒤에는 `scripts/course-style.mts --write`도 다시 돌린다(수업 스타일 자료가 교과목 사전에 있는 과목만 담는다).

## 학사일정

학교 [학부학사일정](https://www.hansung.ac.kr/hansung/6096/subview.do)을 옮긴 CSV(`data-sources/school/학사안내/학사일정_2026_2027.csv`, 머리글 `학년도표시,시작일,끝일,일정,출처`)를 날짜 데이터로 바꾼다.

```
node --experimental-strip-types scripts/calendar-import.mts            # 미리보기
node --experimental-strip-types scripts/calendar-import.mts --write    # src/data/calendar/haksa-2026-2027.json
```

기대 결과: `일정 88건(같은 줄 5건은 뺐다), 신청 기간 45건`(시험 기간 `midterm`·`final` 4건 포함). 트랙변경·트랙선택·일반 전과·다전공 신청·다전공 취소·휴복학·학년별 수강신청에는 `kind`가 붙고, "트랙 바꾸면?" 화면과 지금 할 일이 기준 날짜(오늘, 화면이 넘김) 뒤의 가장 가까운 기간을 보여 준다(`lib/calendar`의 `nextPeriod`).

새 학년도 일정이 나오면 같은 모양의 CSV를 만들어 인자로 주고, 새 파일 이름(`haksa-<시작>-<끝>.json`)을 `src/lib/calendar/index.ts`의 `loadCalendar` 목록에 더한다. 신청 달(`change-rules.json`의 `applicationMonths`)이 달라졌으면 함께 고친다.

## 3. PR

- 제목 예: `data: 경제금융투자트랙 2023~ 교육과정표 반영`
- 본문에 교육과정표 주소, 바꾼 단위, "주의"로 나온 과목, 다시 계산한 시나리오를 적는다.
- 다른 팀원이 교육과정표와 한 줄씩 대조하고 승인한다.
