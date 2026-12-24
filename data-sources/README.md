# data-sources: 규칙 데이터의 원자료

`src/data/curriculum`의 과목표를 만든 원자료다. 모두 한성대학교 공식 홈페이지에서 2026-11-26에 받았고, 학생 개인정보는 없다.
PDF·pptx·이미지는 저장소에 넣지 않고 아래에 출처 주소만 적는다.

## 교육과정표 (`school/교육과정표/`, 변환용 CSV는 `curriculum/변환용_CSV/`)

트랙별 과목표는 첨부파일이 아니라 각 트랙(학과) 홈페이지의 "교육과정소개" 메뉴에 표로 있다.
다른 트랙도 같은 방식이다: 대학_트랙 메뉴(https://www.hansung.ac.kr/hansung/6081/subview.do) → 단과대학 → 트랙 "바로가기" → "교육과정소개".

| 단위 | 교육과정소개(과목표) | 교과목로드맵(커밋하지 않음) |
|---|---|---|
| 기업ㆍ경제분석트랙 | https://hansung.ac.kr/SclScn/5276/subview.do | https://hansung.ac.kr/SclScn/5277/subview.do (pptx) |
| 경제금융투자트랙 | https://hansung.ac.kr/SclScn/5283/subview.do | https://hansung.ac.kr/SclScn/5284/subview.do (pptx) |
| 빅데이터트랙 | https://hansung.ac.kr/Engineering/4896/subview.do | https://hansung.ac.kr/Engineering/4897/subview.do (png) |
| 융합보안학과 | https://hansung.ac.kr/CreCon/2789/subview.do | https://hansung.ac.kr/CreCon/2790/subview.do (jpg) |
| 마이크로디그리 | https://hansung.ac.kr/hansung/6215/subview.do (과목명만) | 없음 |

| 파일 | 내용 |
|---|---|
| `school/교육과정표/학교홈페이지_원본표/*_교육과정소개.csv` | 학교 표를 그대로 옮긴 것(학년, 학기, 교과구분, 교과목코드, 교과목, 학점, 시간, 이론, 실습) |
| `curriculum/변환용_CSV/4개단위_합본.csv` | `scripts/curriculum-csv.mts`에 넣은 파일. 단위별 파일 4개는 같은 내용을 나눈 것 |
| `school/교육과정표/마이크로디그리_과목구성.md` | AI 활용, 개인정보보호 실무 과정의 과목명과 찾을 수 있는 과목코드 |

다시 만들기:

```
node --experimental-strip-types scripts/curriculum-csv.mts data-sources/curriculum/변환용_CSV/4개단위_합본.csv          # 미리보기
node --experimental-strip-types scripts/curriculum-csv.mts data-sources/curriculum/변환용_CSV/4개단위_합본.csv --write
```

### 변환용 CSV를 만들 때 정한 것

1. **적용학번시작은 2023으로 적었다.** 학교 페이지에는 어느 학번부터 적용되는지 적혀 있지 않다. 가상 학생 가운데 가장 이른 입학년도(2023)에 맞춘 가정이고, 각 단위 파일의 `_unverified`와 화면에 "학교 홈페이지 현재 교육과정 기준"으로 밝혔다. 학부(과) 사무실에서 확인하면 고친다(`docs/decisions.md` 22).
2. 같은 과목이 1·2학기에 두 번 나오면 한 줄로 합치고 개설학기를 `1·2`로 적었다(예: 경제원론I, 컴퓨터프로그래밍, 정보보안개론).
3. 변환 도구는 같은 과목코드의 개설학기가 모든 단위에서 같아야 해서, 네 단위의 학기를 합쳤다. 예: 미시경제학(R013012)은 기업경제 표에 1학년 2학기·2학년 1학기, 경금투 표에 2학년 1학기로 나와 `1·2`로 적었다.
4. 선수과목은 학교 표에 없어 비워 두었다.
5. 학교 표에서 이상해 보이는 곳은 그대로 두었다. 기업경제 표의 미시경제학은 1학년 2학기(이론 3)와 2학년 1학기(실습 3) 두 줄로 나온다.

개설 과목 학점 합계(전공기초/전공필수/전공선택): 기업경제 3/21/48, 경금투 3/21/48, 빅데이터 3/21/108, 융합보안 3/21/84.

### 전체 트랙·학과 57개 (2026-11-26)

학교 자료 원본은 `school/교육과정표/`(설명은 `school/README_출처.md`)에 있다. 앱에 넣은 복사본은 `curriculum/변환용_CSV/전체_트랙학과_합본.csv`이고, 원본과 다른 점은 적용학번시작을 2026 → 2023으로 바꾼 것 하나다(`docs/decisions.md` 27). 이 파일이 `4개단위_합본.csv`를 대신한다(57개 단위의 개설학기를 합친 값이라, 두 파일을 번갈아 넣으면 개설학기가 바뀔 수 있다).

```
node --experimental-strip-types scripts/curriculum-csv.mts data-sources/curriculum/변환용_CSV/전체_트랙학과_합본.csv --write
node --experimental-strip-types scripts/curriculum-directory.mts --write   # 단위 고르기 목록(directory.json)
```

### 교양 (2026-11-27)

`src/data/curriculum/catalog.json`의 교양 과목과 `common.json`의 학번별 교양 요건(liberalArtsCredits, liberalRules)은 아래 자료를 `scripts/liberal-import.mts`로 옮긴 것이다(쓰는 법은 `docs/curriculum-import.md` "교양 넣기"). 교수 이름·강의실은 없다.

| 파일 | 내용 | 출처 |
|---|---|---|
| `school/교육과정표/교양교과목_2026-11-26.csv` | 상상력교양대학 교육과정소개 표 그대로. 기초교양학부 교필 24줄, 소양핵심교양학부 선필교 189줄, 자율교양학부 일교 48줄 | https://hansung.ac.kr/LibArt/5417/subview.do , https://hansung.ac.kr/LibArt/5432/subview.do , https://hansung.ac.kr/LibArt/5437/subview.do |
| `school/교육과정표/교양교과목_영역포함_2026-11-27.csv` | 위 표(273과목)에 학교 시간표 조회의 "과목군"(영역)과 2025-1~2026-2 학기별 개설 여부를 붙인 것. 선택필수교양 184과목 가운데 170과목의 영역이 있다(인문학 36, 사회과학 46, 자연과학 및 정보기술 29, 예술과 체육 28, 융합교양 28, 한국어 집중 과목군 3). 14과목은 2025~2026년에 열리지 않아 영역이 비어 있다 | https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp (2025~2026 여섯 학기) |
| `school/교양/교양_학번별_이수요건_2026-11-27.json` | 학번별(16 / 17~18 / 19~23 / 24 이후, 15 이전은 참고) 교양필수 묶음과 인정 과목코드, 선택필수교양 영역 규칙, 자율선택 학점, 영어 면제, 상상력인재학부·글로벌인재학부 예외, 19~23학번의 옛 교양필수 영역 인정, 단과대학별 교양필수 개설 학기 | 교양교육과정 이수학점 https://www.hansung.ac.kr/hansung/6219/subview.do , `school/PDF_텍스트/교육과정표/2026-1학기 수강신청 안내 및 학업이수가이드_260206.md` p.16~26. 과목코드는 시간표 조회의 2016-1~2026-겨울 교양 개설 기록에서 이름으로 찾았다 |
| `school/교양/교양과목_2016-2026_이력.csv` | 2016~2026년에 열린 교양 과목 978개(과목코드, 이름, 학점, 학기별 이수구분과 영역, 첫·마지막 개설, 2026 개설 여부) | 시간표 조회 2016-1~2026-겨울 |
| `school/교양/hdh_liberal_timetable_2016_2026.json` | 위 두 파일의 원자료(학기별 개설 과목, 이수구분, 학점, 과목군) | 시간표 조회 |

평점은 https://www.hansung.ac.kr/hansung/6231/subview.do 기준이다(A+ 4.5, A0 4.0, B+ 3.5, B0 3.0, C+ 2.5, C0 2.0, D+ 1.5, D0 1.0, F 0. 총 평점평균 = 총 평점계 / 총 신청학점수, 11학번 이후 F 포함). 엔진의 `GRADE_POINT`와 같다.

도구가 정한 것:

1. 지금 개설 과목은 교양교과목_영역포함 CSV의 273과목과, 이력 CSV에서 2026년에 열린 과목이다. 그 밖의 옛 과목은 `retired: true`, `lastOffered`(마지막 개설 학기)를 달고 `offered`에 마지막으로 열린 학기를 넣는다. 로드맵에서는 고를 수 없고 이수 기록 판정에만 쓴다.
2. 학기별 영역(`liberalAreas`)은 이력 CSV의 "영역(학기)"를 그대로 옮긴다. 여름학기는 1학기, 겨울학기는 2학기 뒤로 본다. 판정은 학생이 들은 학기의 영역으로 한다.
3. 학점이 1~4가 아닌 과목 3개(글로벌 사회공헌Ⅱ·Ⅲ 6학점, Ⅳ 9학점)는 교과목 사전 형식에 맞지 않아 넣지 않았다. 학기마다 학점이 달랐던 옛 과목(이력 CSV 학점 "2/3", 45개)은 마지막 개설 학기의 학점을 쓴다.
4. 트랙기초처럼 전공 과목표(units)에도 있는 과목(CTA·CTE·CTH·CTS…, 16개)은 전공 과목표 값을 그대로 둔다.
5. 지금 이수구분이 일반선택(일선)·전공선택(전선)인 과목은 `liberalArts`를 붙이지 않는다(로드맵에서 일반선택으로 고른다).

### 마이크로디그리

2026-11-27부터 29개 과정 전체를 `school/시간표/마이크로디그리_과목코드_2026.csv`에서 `scripts/curriculum-md.mts`로 넣는다(`docs/curriculum-import.md` "마이크로디그리 넣기"). 과목코드를 모두 찾은 과정은 14개이고, 나머지 15개 과정은 찾은 과목만 코드로, 못 찾은 과목(시간표에 없음, 같은 이름 과목코드 여럿)은 `uncodedCourses`에 있다. 아래는 그 전(2026-11-26)에 두 과정을 손으로 넣을 때의 기록이다.

AI 활용 마이크로디그리(`md-ai`)의 네 과목은 교양 과목이라 교양교과목 CSV에서 과목코드를 찾았다: AI와 SW 기초 GEN0926, 생활속의 빅데이터 GEN0726, 생활속의 인공지능 GEN0727, 생성형 AI의 활용 GEN0960(모두 3학점).

개인정보보호 실무는 학교 페이지에 과목명만 있다. `md-privacy`에는 융합보안학과 표에서 이름이 같은 두 과목(Y040005 컴퓨터 프로그래밍 기초, Y040029 융합보안 캡스톤 디자인)만 과목코드를 넣었다.
Y040035(개인정보보호 실무 프리인턴십)는 MD 과목명(개인정보보호 관리체계 프리인턴쉽)과 달라 넣지 않았다. 나머지 과목코드는 종합정보시스템 시간표·수업계획서 조회에서 찾아야 한다
(https://info.hansung.ac.kr/jsp_21/student/kyomu/siganpyo_aui.jsp?viewMode=oc). 확인 전 과목은 단위 파일의 `uncodedCourses`(이름)와 `_unverified`에 있다.

## 비교과 (`school/비교과프로그램/`)

`src/data/extracurricular`의 원자료다. 학교 안내 PDF는 커밋하지 않고 필요한 내용을 CSV·md로 옮겼다(2026-11-26).

| 파일 | 내용 | 출처 |
|---|---|---|
| `school/비교과프로그램/2026_비교과프로그램_연간목록.csv` | 2026학년도 학교 공식 비교과 프로그램 325개(영역, 운영부서, 프로그램명, 중분류, 학기, 포인트, 기타) | 2026학년도 HS 학생성공 비교과 교육과정 가이드북(https://hsportal.hansung.ac.kr/ko/board/notice/view/23439) |
| `school/비교과프로그램/스마트자기관리시스템_모집중_비교과_2026-11-26.csv` | 2026-11-26에 모집 중이던 33개(핵심역량, 신청·운영 기간, 인재인증, 상세 주소) | https://hsportal.hansung.ac.kr/ko/program/all |
| `school/비교과프로그램/비교과_포인트_규정_2026.md` | 졸업 기준, 학기 한도, 이월, 8학기 차 400 한도, 활동 기간, 포인트 산정 기준, 한성도전장학금 | 가이드북 61~68쪽, 2026-1학기 학업이수가이드 35~36쪽, 포인트 신청 안내 공지 |
| `school/비교과프로그램/교외비교과_배점표_2025-12-02.csv` | 자격증·어학·봉사·공모전·논문·기타 활동 포인트 | https://hsportal.hansung.ac.kr/ko/board/notice/view/12313 |
| `school/비교과프로그램/트랙별_비교과프로그램.md` | 트랙 홈페이지의 상시 프로그램(원문 정리) | 각 트랙 홈페이지 "비교과프로그램" 메뉴 |
| `school/비교과프로그램/트랙_상시_비교과_2026-11-26.csv` | 위 md에서 포인트가 있는 11개(기업ㆍ경제분석 3, 경제금융투자 3, 빅데이터 5)를 변환용으로 옮긴 표. 유형·학기는 HDH가 정함 | 같은 페이지 |
| `school/비교과프로그램/스마트자기관리시스템_2025-2026_전체_역량_2026-11-27.csv` | 스마트자기관리시스템 전체 목록(신청 시작 2025-02 이후 1,110개) 가운데 2025·2026학년도 1,079개의 상세 페이지 "핵심역량 지수". 핵심역량 칸은 지수가 0보다 큰 역량 | https://hsportal.hansung.ac.kr/ko/program/all |
| `school/비교과프로그램/연간목록_실제역량_매칭_2026-11-27.csv` | 연간 목록 325줄마다 맞춘 스마트자기관리시스템 프로그램 번호·제목, 실제 핵심역량, 역량별 비율, 기준연도, 인재인증·모집대상·학년(시스템), 맞춘 방법 | 위 표 + 연간 목록 |
| `school/비교과프로그램/원자료/hdh_hsportal_all_2025-02_2026-11.json` | 스마트자기관리시스템 프로그램 1,110개 상세(회차 수 sessions, 운영 기간 operate, 핵심역량 지수). `src/data/extracurricular/sessions.json`(최적 조합의 시간 비용)과 `operated.json`(2025·2026학년도 운영 기록 1,079개, K-2)을 만든다 | https://hsportal.hansung.ac.kr/ko/program/all (2026-11-26 수집) |

다시 만들기: `docs/extracurricular-import.md`.

## 학교 자료 모음 (`school/`)

다음 작업(`docs/prompts/D-units-notices-overseas.md`)에 쓸 학교 자료를 2026-11-26에 모은 폴더를 구조 그대로 옮겼다. CSV·md·txt·json만 넣었고 PDF·pptx·jpg·png는 빼서, 원본 주소는 `school/README_출처.md`에 있다. `교육과정표/`는 57개 트랙·학과 과목표와 85개 단위 목록, `공지사항/`은 현장실습·IPP·추천채용·교환학생 공지 174건, `교환학생/`은 교환학생 규정과 해외 프로그램·교류대학 목록, `비교과프로그램/`은 위 비교과 자료(`비교과프로그램/원자료/`에 스마트자기관리시스템에서 모은 원본 JSON, 연간 목록 운영부서 정정 목록, 표를 만든 파이썬 스크립트), `PDF_텍스트/`는 학교 PDF·pptx·이미지를 쪽마다 글자로 바꾼 변환본(목록은 `school/PDF_텍스트/README.md`)이다. 이 폴더는 원자료 보관용이라 손으로 고치지 않고, 앱에 넣을 때 바꿔야 하는 파일만 `curriculum/변환용_CSV/`에 복사본을 만들어 쓴다(2026-11-30 V-1에서 내용이 같은 `curriculum/`·`extracurricular/` 복사본은 지우고 이 폴더로 모았다. 남은 `curriculum/변환용_CSV/` 6개는 적용학번시작이 2023으로 원본(2026)과 달라 남겼다).

## 체험 학생 원자료 (없음)

체험 학생은 모두 가상 인물이라 원자료 폴더가 없다(`src/data/scenarios/*.json`의 `_note`). 팀원 동의 기록으로 만든 `scenarios/` 폴더는 저장소 공개 준비(2026-12-04, `docs/public-readiness.md`)에서 지웠다.

## 커밋하지 않은 자료(출처만)

| 자료 | 출처 |
|---|---|
| 2026 유연학사제 및 트랙가이드북(175쪽, 과목코드 표 없음) | https://www.hansung.ac.kr/hansung/6213/subview.do 첨부 |
| 2026-1학기 수강신청 안내 및 학업이수가이드(56쪽) | https://www.hansung.ac.kr/bbs/hansung/2127/60429/download.do |
| 트랙별 교과목로드맵(pptx, png, jpg) | 위 표의 교과목로드맵 주소 |
| 2026학년도 HS 학생성공 비교과 교육과정 가이드북, 2024 비교과 편람, 스마트자기관리시스템 학생 활용 매뉴얼, 교외비교과활동 배점표(PDF) | https://hsportal.hansung.ac.kr/ko/board/notice/view/23439, https://hsportal.hansung.ac.kr/ko/board/notice/view/12313 |

## 학교 시간표 (`school/시간표/`, 2026-11-27)

학교 "시간표 및 수업계획서조회"(https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp , 로그인 없이 공개)에서 2025-1, 2025-2, 2026-1, 2026-2, 2026-여름, 2026-겨울 여섯 학기, 전공 113개, 5,626줄을 모은 것이다. 교수 이름·강의실·수업계획서 번호는 저장하지 않았다. 수업계획서 선수과목 원문 한 줄에 있던 교수 이름은 저장소에 옮길 때 "이름 지움"으로 바꿨다. 이 폴더는 원자료라 손으로 고치지 않는다.

| 파일 | 내용 | 쓰는 곳 |
|---|---|---|
| `시간표_개설과목_2025-2026.csv` | 학기·개설전공별 과목(과목코드, 이수구분, 학점, 학년, 주야, 수업방식, 교양영역, 분반수) | 아래 파일들의 원자료 |
| `hdh_timetable_2025_2026.json` | 위 표의 원자료(학기별 전공 목록과 분반을 합친 과목) | |
| `과목별_개설학기_2025-2026.csv` | 과목 1,678개의 학기별 개설 여부(O), 2026·2025 개설 학기, 개설 전공, 이수구분 | `scripts/curriculum-timetable.mts` → `catalog.json`의 `recentOffering`(최근 개설 정보) |
| `개설학기_보정_제안.csv` | 과목표의 개설 학기와 시간표가 다른 53과목과 판단 | 대조 결과(`docs/verified-facts.md`) |
| `단위별_과목표_시간표_대조.csv` | 57개 단위의 과목표와 시간표 대조(이수구분이 다른 과목, 시간표에만 있는 과목) | `docs/verified-facts.md` |
| `미지원단위_변환용_넣을수있음.csv` | 지원하지 않던 단위 14개의 변환용 CSV(436줄) | `scripts/curriculum-csv.mts`로 넣음 |
| `미지원단위_변환용_넣을수있음_방법포함.csv` | 위 표에 과목별 방법(_방법 칸: 홈페이지 과목표+시간표 과목코드, 다른 전공 개설, 이름 비슷, 시간표만) | 단위 파일의 `_note` |
| `미지원단위_요약.csv`, `미지원단위_과목코드_못찾음.csv`, `미지원단위_변환용_부족(참고).csv` | 28개 미지원 단위의 학점 합계와 넣을 수 있는지, 과목코드를 못 찾은 과목, 학점이 모자라 넣지 않은 단위의 변환용 표 | `전체_단위목록.csv`의 상태 문구 |
| `마이크로디그리_과목코드_2026.csv` | 학교 Micro Degree 안내(https://www.hansung.ac.kr/hansung/6215/subview.do)의 2026 운영 29개 과정 121과목에 시간표 과목코드를 이름으로 붙인 것 | `scripts/curriculum-md.mts` → `units/md-*.json` |
| `선수과목_수업계획서_2026.csv`, `hdh_prereq_2026.json` | 2026-1·2026-2 수업계획서의 "선수과목" 칸 원문과 과목코드로 찾은 결과(전공 1,112과목) | `scripts/curriculum-prereq.mts` → 단위의 `prerequisites`(source: syllabus-2026) |
| `교양_영역_개설학기_2025-2026.csv` | 교양 과목의 학기별 영역(과목군)과 개설 | 참고(교양은 `school/교양/`으로 넣는다) |

### 지원 단위 14개 더하기(57개 → 71개)

```
node --experimental-strip-types scripts/curriculum-csv.mts data-sources/school/시간표/미지원단위_변환용_넣을수있음.csv          # 미리보기
node --experimental-strip-types scripts/curriculum-csv.mts data-sources/school/시간표/미지원단위_변환용_넣을수있음.csv --write
node --experimental-strip-types scripts/curriculum-directory.mts --write
```

만든 방법: 홈페이지 과목표(과목명·이수구분·학년학기)에 시간표의 과목코드·학점을 이름으로 맞춰 붙였고, 홈페이지 표에 없지만 그 전공 시간표에 전기·전필·전선으로 열린 과목을 보탰다. 홈페이지 과목표가 없는 부동산트랙·인테리어디자인트랙은 시간표만으로 만들었다.
정한 것: 출처 칸의 "+ 시간표 [P01C]" 같은 메모는 변환 도구가 버리고 주소만 `_source`에 남긴다. 옛 교양 이력으로 `retired`(2017-2 마지막 개설)가 붙어 있던 트랙기초 4과목(CTA0008, CTE0005, CTS0006, CTS0007)은 전공 과목표에 들어오면서 전공 과목으로 되돌렸다. 적용학번시작 2023은 기존 단위와 같은 가정이다.

### SW연계전공 과목 12개 (2026-12-25)

`hdh_timetable_2025_2026.json`의 개설 전공 `Y060`(SW연계전공)에 열린 AI·SW 과목 12개(Y060001~Y060014 가운데)를 `catalog.json`에 넣었다. 과목코드·과목명·학점·개설 학기는 시간표 그대로다. 사전에 없으면 이 과목을 들은 학생의 성적표에서 학점이 빠져서 넣었다.
정한 것: 이수구분이 모두 일선이라 일반선택으로 센다. 2026학년도에 열리지 않은 Y060001은 옛 과목(`retired`)으로 두었다. 연계전공의 졸업요건(39학점)은 계산하지 않는다.
다음에 할 일: 2027학년도에 새로 생기는 과정(AI·패션, AI·비즈니스 융합, AI·모빌리티 융합)의 과목은 아직 열린 적이 없어 과목코드가 없다. 2027-1 시간표가 나오면 같은 방법으로 더하고 `scripts/course-style.mts --write`, `npm run sources:index`를 다시 돌린다. `tests/linked-major-courses.test.ts`가 시간표와 사전을 대조한다.

## 학사안내 (`school/학사안내/`, 2026-11-27)

| 파일 | 내용 | 출처 |
|---|---|---|
| `학사일정_2026_2027.csv` | 2026·2027학년도 연간 학사일정 93건 | 학부학사일정 https://www.hansung.ac.kr/hansung/6096/subview.do |
| `학교홈페이지_학사안내_원문_2026-11-27.md` | 학사 안내 35개 페이지 원문(수강신청, 재수강, 학점이월, 계절학기, 트랙·다전공, Micro Degree 등). 부서 전화번호는 저장소에 옮길 때 "(전화번호 지움)"으로 바꿨다 | https://www.hansung.ac.kr 학사 안내 |
| `휴학_복학_원문_2026-11-27.md` | 휴학·복학·자퇴·재입학 원문(전화번호 지움) | https://www.hansung.ac.kr/hansung/6248, 6249, 6250, 6251, 6113, 6244/subview.do |

학사일정은 `scripts/calendar-import.mts`로 `src/data/calendar/haksa-2026-2027.json`을 만든다(`docs/curriculum-import.md` "학사일정").

## 대학원 (`school/대학원/`, 2026-11-27)

| 파일 | 내용 | 출처 |
|---|---|---|
| `README.md` | 수집 방법과 학석사연계과정 요건 요약 | https://www.hansung.ac.kr/hansung/6216/subview.do |
| `일반대학원_학과_2026-11-27.csv` | 일반대학원 28개 학과(계열별)와 가까운 학부 트랙·학과(HDH 추정). 학과 사무실 위치·전화는 넣지 않았다 | https://www.hansung.ac.kr/hansung/6092/subview.do , 특수대학원 6093 |
| `트랙별_교수_전공분야_2026-11-27.csv` | 단과대학 홈페이지 트랙·학과별 교수소개 69쪽의 교수 수, 직위별 수, 전공 분야, 홈페이지 링크가 있는 교수 수(이름·연락처 없음). "과목표 페이지" 칸은 교수소개 번호 + 1로 추정한 값 | 단과대학 홈페이지(HmnArt, SclScn, Design, Engineering, CreCon) 교수소개 |

`scripts/grad-import.mts`가 `src/data/grad/departments.json`, `faculty-fields.json`을 만든다(교수소개 줄은 "소속" 칸 이름으로 `directory.json` 단위와 맞추고, 못 맞춘 줄은 넣지 않는다). `combined-degree.json`은 학사안내 원문(6216·6234·6236) 값이다.

## 수업 스타일 (`school/수업스타일/`, 2026-11-27)

| 파일 | 내용 | 출처 |
|---|---|---|
| `수업스타일_과목별_2026.csv` | 과목 1,406개 요약(과목당 최대 3분반, 분반 2,360개): 평가 비율 최소·최대·평균, 시험 비중, 과제·발표 비중, 수업 방식, 교수법, 운영 방식, AI 활용·영어 강의·캡스톤·산업체 연계 분반 수, 역량 비율 평균, 스타일 태그, 분반마다다름 | 시간표 및 강의계획서조회 https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp (로그인 없이 공개)의 2026-1·2026-2 수업계획서, 2026-11-27 수집 |
| `hdh_syllabus_style_2026.json` | 분반별 원값(칸 뜻은 파일의 `fields`) | 위와 같음 |
| `README.md` | 칸 뜻, 태그 기준(시험 중심 = 중간+기말 평균 70% 이상 등), 주의 | |

교수 이름·이메일·전화·면담 시간은 받지 않았다. 앱에는 `scripts/course-style.mts`로 교과목 사전에 있는 과목만 `src/data/curriculum/course-style.json`에 넣는다(`docs/curriculum-import.md` "수업 스타일"). 교수가 적은 계획이라 분반마다 다르고 실제 수업과 다를 수 있어, 화면에는 "수업계획서 기준(2026), 분반마다 다를 수 있어요"를 함께 보여 준다.
