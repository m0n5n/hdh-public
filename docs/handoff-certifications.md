# 이어서 할 사람을 위한 메모: 트랙 관련 자격증

- 브랜치: `data/certifications` (main `9d35059`에서 갈라짐)
- 상태: 2026-11-26에 큐넷 조사(83개), meta.json 합치기, 데이터 만들기, 김상상 시나리오 테스트, 360px 화면 확인까지 끝났다. research/meta-*.json 여덟 개를 scripts/certifications/meta.json 하나로 합쳤다(앞으로는 meta.json만 고친다). 확인하지 못한 자격(21개)은 데이터에 status: needs-check로 넣고 화면에서 숨겼다.
- 확인 필요 목록: https://github.com/m0n5n/hdh/issues/7 (확인되면 meta.json의 review를 "verified"로 바꾸고 다시 만든다)
- 남은 일: "다음에 할 순서" 7(합친 뒤 certifications-watch를 손으로 한 번 돌리기). 아래 "멈춘 것"과 "다음에 할 순서" 1~6은 지난 기록이다.
- 목표: 학생의 트랙·학과 소개 페이지에 적힌 자격증을 비교과와 역량 화면에 보여 주고, 신청 사이트 링크와 다음 접수 일정(또는 "발표 전")을 붙인다. 데이터가 낡으면 매주 GitHub Actions가 이슈로 알린다.
- 운영 방법 전체는 `docs/certifications-import.md`.

## 끝난 것

| 무엇 | 어디 |
|---|---|
| 데이터 형식(zod)과 검사, 학생 조합에 맞는 자격증 고르기, 기준 날짜(인자)로 다음 접수 찾기, 일부 회차만 시험이 있는 종목(`scheduleRounds`), 과목 이수 자격(`route: "coursework"`) | `src/lib/certifications/` |
| 화면 값(다음 접수 문장, 색, 어느 소개 페이지에 나왔는지) | `src/features/extracurricular/viewModel.ts`의 `buildCertificationsViewModel` |
| 화면 카드(이름, 다음 접수 태그, "신청하기 ↗" 외부 링크 칩, 자세히) | `src/features/extracurricular/components/Programs.tsx`의 `Certifications`, `/activities`에 붙임. `Chip`에 `href`를 더함(`src/components/ui.tsx`) |
| 문구 | `src/content/ko.ts`의 `certifications`, `ui.newWindow` |
| 학교 소개 페이지 81개 단위의 자격증 표기(원문 그대로)와 페이지 지문 | `scripts/certifications/pages.json` |
| 표기 311가지 → 자격증 후보 209개 대응표(자격증이 아닌 표기는 `unmatched`와 이유) | `scripts/certifications/aliases.json` |
| 데이터 만들기 스크립트(폐지·미확인 자격은 빼고 표기를 `unmatched`로, 날짜가 맞지 않는 회차는 빼고 알림) | `scripts/certifications-build.mts`, `npm run certifications:build` |
| 매주 살피기(페이지 지문 비교, 남은 회차 없는 자격 모으기 → 이슈) | `scripts/certifications-watch.mts`, `.github/workflows/certifications-watch.yml` |
| 테스트(손으로 계산한 작은 가상 데이터) | `tests/certifications.test.ts` |
| 문서 | `docs/certifications-import.md`, CLAUDE.md 폴더 설명 |

조사한 단위: 크리에이티브인문예술대학 12, 미래융합사회과학대학 12, 디자인대학 13, IT공과대학 20, 창의융합대학·글로벌인재대학·미래플러스대학 24. 상상력교양대학 3곳은 교양 교육 단위라 뺐다. 저장소 단위와 이은 곳은 경제금융투자트랙(`track-econ-fin`), 기업ㆍ경제분석트랙(`track-biz-econ`), 빅데이터트랙(`track-bigdata`), 융합보안학과(`dept-convergence-security`).

## 멈춘 것

1. **큐넷 자격 조사(83개)는 결과 없이 멈췄다.** `scripts/certifications/research/candidates-qnet.json`의 후보 전부가 아직 시행 여부·정식 이름·시행기관·신청 사이트·일정이 없다. 범위:
   - 국가기술자격: 정보처리·정보보안·정보통신·방송통신·무선설비·전자·전자계산기·임베디드·반도체·의공·전기 계열, 컴퓨터그래픽스운용·웹디자인·전자출판·멀티미디어콘텐츠제작·게임 3종, 컬러리스트·시각/제품/서비스경험디자인·제품응용모델링, 실내건축·건축·전산응용건축제도, 기계설계·일반기계·메카트로닉스·공장자동화·기계 기술사·로봇기구·에너지관리·공조냉동·전산응용기계제도, 품질경영·산업안전·인간공학·사회조사분석사, 도시계획·교통·지적, 컨벤션기획사·호텔서비스사·소비자전문상담사, 빅데이터분석기사, 미용사 4종
   - 국가전문자격: 물류관리사, 경영지도사, 기술지도사, 공인노무사, 감정평가사, 관세사, 세무사, 변리사, 행정사, 공인중개사, 국내여행안내사, 관광통역안내사, 박물관 및 미술관 준학예사
   - 큐넷 정기 시험 일정 묶음 `qnet-engineer`(기사·산업기사), `qnet-craftsman`(기능사), `qnet-pe`(기술사)도 아직 없다.
2. **끝난 조사 3개는 원본 그대로만 저장했다.** 아직 하나의 `meta.json`으로 합치지 않았다.
   - `research/meta-fin.json`: 54개. active 51, renamed 2, not-found 1. 39개에 일정.
   - `research/meta-it.json`: 55개. active 28, renamed 7, abolished 10, not-found 10. 13개에 회차 97건.
   - `research/meta-misc.json`: 17개. active 15, renamed 1, not-found 1. 7개에 일정.
3. **`src/data/certifications/certifications.json`은 임시 자리표시 파일이다**(자격증·단위 각 1개). 그래서 `tests/certifications.test.ts`의 "저장소의 자격증 데이터" 2건이 실패한다(나머지 24건은 통과). 다른 테스트 파일은 손대지 않았다.
4. 화면은 아직 눈으로 확인하지 않았다(휴대폰 폭 360px).

## 합칠 때 정해 둔 것(아직 반영 전)

- **판매관리사**(`sales-manager`): meta-fin은 "유통관리사로 바뀜"이라고 했지만 검색 결과로만 확인했다. 유통관리사가 따로 있어 그대로 이으면 겹친다. 넣지 말고 `status: "abolished"`, `note: "유통관리사로 바뀐 것으로 보임, 대한상공회의소 원문 확인 필요"`로 바꿔 `unmatched`로 보낸다.
- **`_unverified`를 달 것**: 샵마스터·VMD·패션스타일리스트·컴퓨터패션디자인운용마스터(같은 이름의 민간자격이 여러 기관에 있어 (사)한국직업연구진흥원으로 고름), ISM(정보보안관리사, 시행기관이 대학 페이지가 뜻한 곳인지 모름). 빌드 스크립트가 `_unverified`를 데이터에 그대로 옮긴다.
- **기록물관리 전문요원**: 학사는 교육과정 이수 뒤 행정안전부 시험이라 `route: "exam"`(meta-misc 그대로).
- **금융투자협회 자격·AFPK의 종류**: 국가공인 여부를 확인하지 못해 `private`. 종류는 화면에 나오지 않는다. PR에 확인할 것으로 적는다.
- **주니어 TESAT**: 중·고생 대상이지만 기업경영트랙 페이지에 적혀 있어 학교 표기대로 둔다. 뺄지는 팀이 정한다.
- 공식 페이지 날짜가 이상한 회차(리눅스마스터 2601회 1차 시험일이 접수 마감보다 앞섬, PCT 108회 접수 마감 비어 있음)는 빌드 스크립트가 빼고 목록으로 알린다.

## 다음에 할 순서

1. 큐넷 조사를 다시 한다. 후보는 `research/candidates-qnet.json`, 결과 형식은 `docs/certifications-import.md`와 다른 `research/meta-*.json`을 따른다. 묶음 일정(`groups`)과 종목별 `scheduleRounds`를 함께 넣는다. 2027 큐넷 일정은 2026-11-26 기준 공고 전이었으니 다시 확인한다.
2. `research/meta-*.json` 네 개를 `scripts/certifications/meta.json` 하나로 합친다(`checkedAt`, `groups`, `certifications`). 위 "합칠 때 정해 둔 것"을 반영한다.
3. `npm run certifications:build`로 넣지 않은 자격과 뺀 회차를 확인하고, `--write`로 데이터를 만든다(임시 파일을 덮어쓴다).
4. `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. 저장소 데이터 테스트 2건이 통과해야 한다. 김상상(기업ㆍ경제분석 + 경제금융투자)에게 보일 자격증 목록을 손으로 세어 시나리오 테스트를 하나 더한다.
5. `npm run dev`로 `http://localhost:3000/#kim/activities`에서 카드를 휴대폰 폭으로 확인한다. 자격증이 많으면(기업ㆍ경제분석 + 경제금융투자는 30개 넘게 나올 수 있음) 처음 몇 개만 보이고 "더 보기"로 펼치는 방식이 필요할 수 있다(디자인 결정).
6. Draft PR을 준비 상태로 바꾸고, 출처 주소와 확인할 것 목록을 PR에 적는다. 규칙 데이터 PR이라 팀원 한 명이 원자료와 대조한다.
7. 합친 뒤 Actions의 certifications-watch를 한 번 손으로 돌려(`workflow_dispatch`) 이슈가 열리는지 본다.

## 알아 둘 것

- 학교 페이지 주소 몇 개는 바뀌었다(예: 경제금융투자트랙 `/SclScn/9788` → `/SclScn/5281`). `pages.json`에는 지금 주소가 들어 있다.
- 금융·데이터분석트랙(`/SclScn/5288`) 소개 페이지는 경제금융투자트랙 페이지와 내용이 똑같다. 학교 쪽 실수로 보여 학과 확인이 필요하다.
- 계산 모듈은 날짜를 읽지 않는다. 화면이 `todayIso()`(`src/features/demo/data.ts`)로 브라우저의 오늘 날짜를 넘긴다.
