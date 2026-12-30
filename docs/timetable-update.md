# 새 학기 시간표 넣기 (시간표 짜 보기 자료)

시간표 짜 보기(`/timetable`)의 분반 자리 · 겹침 · 다른 분반 제안은 학교 시간표 CSV에서 만든 `src/data/timetable/<학기>.json`으로 동작한다. 새 학기 시간표가 나오면 **CSV만 바꾸고 build를 다시 돌린다.** 코드는 고치지 않는다.

## 순서

1. 학교 시간표 조회(https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp)에서 받은 표를 지금 CSV와 같은 칸으로 저장한다. 교수 이름은 넣지 않는다.
   - 칸: `term,unitCode,unitName,kwamokcode,kwamokname,isugubun,hakjum,juya,bunban,haknean,haknean_limit,classroom,kwamok_gubun,gwamokgun,bigo`
   - 파일: `data-sources/school/시간표/hdh_timetable_<학기들>.csv` (예: `hdh_timetable_2027-1_2027-2.csv`)
2. 바뀔 내용을 먼저 본다(파일은 쓰지 않음). 학기마다 과목 수, 시간 정보가 있는 과목 비율, 읽지 못한 classroom 표기 수가 나온다. **읽지 못한 표기가 0이어야 한다.**

   ```
   node --experimental-strip-types scripts/timetable/build.mts --csv data-sources/school/시간표/hdh_timetable_2027-1_2027-2.csv --collected 2027-02-10
   ```

3. 읽지 못한 표기가 있으면 `scripts/timetable/classroom.mts`에 규칙을 더하고 `tests/timetable-classroom.test.ts`에 그 표기를 넣는다(아래 "교시 표기 읽는 법").
4. `--write`를 붙여 다시 돌린다. CSV에 든 학기마다 `src/data/timetable/<학기>.json`이 생기고, 두 학기를 합친 이수 학년(`years.json`, 자동 배치 · 진단이 권장으로만 씀)과 주당 대면 · 온라인 시간(`hours.json`, 과목 고르기 목록)이 다시 만들어진다.
5. 화면이 새 학기를 쓰게 한다: `src/lib/timetable/index.ts`의 `TERM_DATA`(1학기 · 2학기 → 자료)에서 import를 새 파일로 바꾼다. 같은 학기 시간표가 나오면 "지난해 같은 학기 기준 예상"이 아니라 그 학기 시간표가 된다(화면 기준 줄은 자료의 `term` · `collected`를 그대로 보여 준다).
6. `npm test`, `npm run typecheck`, `npm run e2e -- e2e/timetable.e2e.ts`를 돌리고, 업데이트 노트(`src/data/changes/changes.json`)에 한 줄을 더한다.

## 교시 표기 읽는 법

학교 강의시간 안내(2026-1 수강신청 안내 p.10, `src/data/rules/class-periods.json`)의 시간 단위 `1, 1M, 2, 2M, …, 14, 14M`을 차례로 0, 1, 2, 3, …으로 센다.

| 요일 | 칸 | 읽는 법 | 예 |
|---|---|---|---|
| 월 · 수 · 목 | 75분 칸 9개(09:00 ~ 22:00) | 칸 하나 = 단위 3개. 칸 j(0부터)는 단위 3j ~ 3j+2 | 월2M~3M = 10:30~11:45, 수4~5 = 12:00~13:15, 수11M~14 = 19:25~22:00 |
| 화 · 금 | 50분 교시 14개(09:00 ~ 22:30) | 교시 하나 = 단위 2개(k, kM) | 화10~12M = 18:00~20:40, 금5~7M = 13:00~15:50 |
| 월 · 수 · 목, 75분 칸 경계가 아님 | | 50분 교시 경계(k ~ jM)면 50분 교시로 읽는다. 아니면 75분 칸 안의 25분 단위로 읽는다 | 수7~8M = 15:00~16:50, 목10M~13 = 18:25~21:10 |
| 토 | 학교 표에 없음 | 화 · 금 50분 교시와 같다고 본다(확인 필요). 0교시는 08:00~08:50으로 본다(확인 필요) | 토7~8M = 15:00~16:50 |

그 밖의 표기:

- `온라인강좌 1.5시간 / 상상관503 수7~8`: `/`로 나눈 조각마다 읽는다. 온라인 시간은 시간표 칸에 놓지 않는다.
- `사이버`, 빈 칸: 시간 정보 없음(학생이 직접 놓거나 놓지 않음).
- `상상파크 AI실습실 화4~4M,금5~6M`: 맨 끝 낱말이 요일 · 교시 목록(`,`로 여러 개), 앞은 강의실(띄어쓰기 있어도 됨).
- 학교 칸 경계에 그대로 맞지 않는 표기(위 표 셋째 · 넷째 줄)는 자료에 `onGrid: false`로 남기고, build가 그 수를 알려 준다.

## 자료 만드는 규칙(build.mts)

- 같은 과목코드가 여러 개설 단위(트랙 · 학과)에 있으면 하나로 합치고, 분반은 `bunban`으로 겹치지 않게 모은다.
- 분반의 수업 시각은 위 규칙으로 정한다. 강의실 · 교수 이름은 자료에 넣지 않는다.
- 2027-1 계획은 2026-1, 2027-2 계획은 2026-2 시간을 "지난해 같은 학기 기준 예상"으로 쓴다(화면에 "기준: 2026-1 · 받은 날 2026-12-04"와 학교 시간표 조회 링크).
