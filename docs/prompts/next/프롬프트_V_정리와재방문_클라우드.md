# 프롬프트 V (클라우드용): 정리(옛 Q) + 기능 합치기·덜어내기 + 다시 찾아오게 하기 (2026-11-30)

W(웹사이트형 디자인) PR이 모두 main에 머지된 뒤에 돌립니다(순서: U → W → V). 예상 5시간~6시간 30분, 브랜치 3개.

결정(문선, 2026-11-30):
- 옛 프롬프트 Q(저장소 정리)를 V-1로 합친다. Q는 따로 돌리지 않는다.
- 화면이 40개가 넘어 처음 온 사람이 길을 잃는다. 겹치는 기능은 합치고, 쓸모가 약한 기능은 메뉴에서 내리거나 지운다. 센터 요청 1~3순위(진로 로드맵, 트랙 추천·변경, 관리자)와 T의 첫 화면 기능 소개·"내 졸업 계획 3문장"은 줄이지 않는다.
- 학사 서비스는 매일 쓰는 앱이 아니다. 매일 오게 하는 장치(출석 도장, 연속 방문 기록, 점수 경쟁)는 넣지 않는다. 학생이 어차피 고민하는 시기(수강신청, 성적 발표, 트랙변경 신청, 비교과 모집, 학기 시작·끝)에 사이트가 먼저 할 일을 내밀어 다시 오게 한다.
- 디자인은 W에서 고친 design.md(잠금, D-022 웹사이트형 표현)를 따른다. 새 화면·카드는 W의 공통 부품(PageHero, Section, Showcase, Reveal, StatBand)으로 만든다. 새 화면·부품도 그 규칙 안에서만 만든다.

| 차례 | 하는 일 | 예상 시간 |
|---|---|---|
| V-1 | 저장소 정리: 안 쓰는 코드·문구, 겹친 자료 폴더, 서로 다른 계산 하나로, 빌드·설정, 문서 | 90~120분 |
| V-2 | 기능 합치기·덜어내기: 화면별 판정표 → 합치기 → 메뉴 정리 → 지우기 | 90~120분 |
| V-3 | 다시 찾아오게 하기: 시기별 할 일, 이번 주 할 일, 지난 방문 뒤 바뀐 것, 캘린더 알림, 재방문 통계 | 120~150분 |

## 연속 실행(클라우드)

```
이 세션은 Claude Code 클라우드 세션이야. 저장소 m0n5n/hdh만 보여. 아래 순서를 혼자 끝까지 진행해 줘. 중간에 나에게 묻지 말고, 정해야 할 게 생기면 더 단순하고 되돌리기 쉬운 쪽으로 정한 뒤 결과 문서에 "내가 정한 것"으로 적어 줘.

0. main에서 npm ci 뒤 npm test, npm run typecheck, npm run lint, npm run build가 통과하는지 먼저 본다. docs/code-review.md, docs/screen-check.md(팀원이 만든 점검 결과)가 있으면 먼저 읽고 V-1·V-2에 반영한다.
1. 이 파일의 V-1 → V-2 → V-3 코드 블록을 차례로 진행한다. 맨 위 "결정"을 모든 단계에 적용한다.
- 브랜치: V-1은 main에서, V-2는 V-1 브랜치에서, V-3은 V-2 브랜치에서 만든다. 단계마다 네 가지 검사(e2e는 가능하면)가 통과하면 커밋·푸시한다. main에 직접 푸시하거나 머지하지 않는다.
- PR: gh api(REST, POST /repos/m0n5n/hdh/pulls)로 base main인 PR을 만들고 설명 맨 위에 "머지 순서 n번째, 앞 PR #○ 다음에 'Create a merge commit'으로 머지"를 적는다.
- 실패하면 30분 고쳐 보고, 못 고치면 브랜치 이름 끝에 -wip를 붙여 푸시만 하고 멈춘다.
- 팀원 두 명이 main에 직접 올리는 중이다(테스트·보안 패치). 단계마다 PR 직전에 origin/main을 합치고, 팀원이 더한 테스트가 깨지면 내 쪽을 고친다. 팀원 테스트를 지우거나 약하게 바꾸지 않는다. src/data/changes/changes.json은 맨 끝에 한 줄만 더한다.
- docs/작업결과-클라우드.md 맨 위 오늘 날짜 구역을 단계마다 갱신해 커밋·푸시한다.
2. 다 끝나면 마지막에 아래 5가지를 한 줄씩 요약해 줘.
- 한 일: 무엇을 바꿨는지
- 확인: 테스트·빌드 결과 (통과/실패 개수)
- 올린 곳: 브랜치 이름, PR 번호
- 남은 문제: 못 고친 것, 확인이 필요한 것
- 다음에 할 일: 내가 직접 해야 하는 것

지킬 것: 비밀 값 금지(VAPID 키 같은 푸시 알림 키도 만들거나 커밋하지 않음), 실제 학생 정보 금지, 교수·직원 이름·연락처 금지, 남의 로고·그림·글꼴 금지, 커밋 이메일 GitHub noreply, 강제 푸시·main 직접 푸시 금지, 브랜치·태그 삭제 금지, DB 마이그레이션 파일은 만들지 않음(필요하면 docs에 SQL 초안만 두고 결과에 적기).
```

## V-1

```
chore/cleanup-v 브랜치. 옛 프롬프트 Q(2026-11-28 점검)를 지금 main에 맞춰 진행한다. 화면 모양과 계산 결과는 바꾸지 말고(3번만 예외), 항목마다 지금 main에서 아직 해당되는지 먼저 확인해. 이미 없어진 것은 건너뛰고 PR에 "이미 해결"로 적어.

1. 안 쓰는 코드 지우기(지우기 전에 src·tests·e2e·scripts 전체에서 다시 검색해 정말 안 쓰는지 확인)
- 2026-11-28에 찾은 안 쓰는 export: schema.ts의 LiberalDistribution·Slot·UnitCourse, consult/remote.ts의 keepShare·sendProposal(로그인 서비스용으로 남길 거면 그대로 두고 주석), sources/viewModel.ts의 DatasetId·datasetById, motion.tsx의 useInViewOnce, palette.ts의 YEAR_BG, ui.tsx의 DoneChip, consult/viewModel.ts의 inboxRowText, CreditSources.tsx의 CustomRecordForm(export만), creditSources/viewModel.ts의 isSourceProblem, glossary/viewModel.ts의 GLOSSARY_CHECKED_AT, certifications/schema.ts의 ScheduleGroup, credit-sources.ts의 SourceConflict, evaluate.ts의 IssueKind, carry.ts의 sumOf, extracurricular/schema.ts의 ProgramType, grad/index.ts의 CombinedTrackId, roadmap/schema.ts의 PlanItemKind. 그 뒤 T·U에서 새로 생긴 안 쓰는 export도 같은 방법으로 찾는다. 타입은 export만 빼도 된다.
- src/content/ko.ts에서 안 쓰는 문구(2026-11-28 목록: 묶음 featureMap, activitiesTab, areaSlot, badgeLabel, certApply, clear, clearMineSub, englishExemptHint, englishExemptOption, gradedShort, gradingTitle, graduateDone, guess, labSitesNote, mapSub, mapTitle, mdSearch, navList, noRecords, noticesTab, nowFixed, otherTitle, prepareSub, recommendSub, requirementsButton, requirementsTitle, ringOrder, roadmapInfo, roadmapTab, status3, statusTab, studyFit, takenCourse, termClosed, toActivities, unitLine)와 그 뒤 새로 안 쓰게 된 키. 동적 키(ko.x[변수])로 쓰는지 꼭 확인하고 지운다.
- 화면 id 'survey'는 V-2 판정표에서 함께 정한다.

2. 겹친 자료 폴더 하나로
- data-sources/curriculum 과 data-sources/school/교육과정표, data-sources/extracurricular 과 data-sources/school/비교과프로그램 의 내용이 똑같은 파일. data-sources/school/… 을 기준으로 정하고, 스크립트·테스트·문서·데이터 파일의 _source 경로를 그쪽으로 맞춘 뒤 겹친 파일을 지운다. 내용이 다른 파일은 지우지 말고 목록만 PR에 적는다. import 스크립트를 다시 돌려 src/data 결과가 바뀌지 않는지 확인한다.
- design/screens에서 같은 이미지 파일(해시가 같은 것)은 하나만 남기고 design-changelog 링크를 맞춘다.

3. 서로 다른 계산 하나로(테스트 먼저)
- "남은 학기": 정규 8학기 − 다닌 학기 − 수강 중 학기(휴학 제외)를 lib 함수 하나로 두고 모든 화면이 그것만 쓰게 한다. 3학년 2학기 수강 중인 학생은 2가 나와야 한다. 이미 하나로 됐으면 남은 곳만.
- 교양 학점 초과 이수 표시를 하나로("28/28 · 8학점 더 들음"). 홈과 이수 현황이 같은 값을 쓴다.
- docs/code-review.md에 "같은 값을 여러 곳에서 계산"으로 적힌 것이 있으면 같은 방법으로 하나로 모은다.

4. 빌드·설정
- package.json prebuild의 "|| exit 0": 실패하면 경고를 출력하고(빌드는 계속), CI에서는 실패로 처리한다.
- next.config.ts 빌드 버전: Vercel에서는 VERCEL_GIT_COMMIT_SHA를 먼저 쓴다(같은 커밋 재배포 때 "새 버전" 알림이 뜨지 않게).

5. 문서 맞추기
- README.md, CLAUDE.md, docs/architecture.md, docs/handoff.md, docs/feature-plan.md를 지금 코드와 맞춘다: 체험 학생 8명, 화면 목록과 개수, npm 스크립트, 폴더 구조, 끝난 계획 표시. 사실과 다른 문장만 고친다.
- docs/prompts/next의 끝난 지시문(M, P, R, S, T, U)은 docs/prompts/done으로 옮긴다(git mv).

PR 설명: 지운 것 목록(파일·줄 수), 건너뛴 것과 이유, 번들 크기 전·후.
```

## V-2

```
design/merge-features 브랜치. 기능 합치기·덜어내기. 화면 수를 줄여 처음 온 학생이 길을 잃지 않게 한다. 계산 엔진(src/lib)은 지우지 않는다. 화면과 메뉴만 정리한다.

1. 판정표 먼저(docs/feature-audit.md)
- src/app의 화면마다 한 줄: 화면, 하는 일 한 줄, 센터 요청 순위(1·2·3·추가·없음), 겹치는 화면, 체험 학생으로 열었을 때 내용이 충분한지, docs/screen-check.md 결과(있으면), 판정.
- 판정은 네 가지 중 하나: 유지(메뉴에) / 합치기(어느 화면의 탭·구역으로) / 내리기(메뉴에서 빼고 관련 화면 안 링크·전체 메뉴·검색으로만) / 지우기.
- 판정 기준:
  - 센터 1~3순위 화면은 유지 또는 합치기만.
  - 같은 질문에 답하는 화면은 하나로 합친다. 후보(직접 확인해서 정할 것): 로드맵 한 개와 여러 개(/roadmap·/roadmaps), 졸업 확인 화면들(/check·/grad·/requirements·/status·/navigate·/diploma-preview), 계획 만들기 진입(/plan·/input·/explore), 알림·할 일(/inbox·/todo·/notices·/calendar), 질문으로 찾기와 길찾기(/questions·/consult), 학교 자료·출처(/sources·/glossary).
  - 재미 기능(/liberal-bingo·/wrapped·/timemachine)은 따로 메뉴에 두지 않는다. 이어지는 화면 안의 카드로 합치거나(예: 돌아보기 → 학기 끝 카드, 타임머신 → 졸업 내비의 "휴학하면?" 구역, 빙고 → 교양 구역) 내린다.
  - 개발용 화면(/design·/design-gallery)은 배포에서 열리지 않게 한다(개발 모드에서만).
  - 'survey'처럼 어디서도 열지 않는 화면은 지운다.
  - 지우기는 "어디서도 안 쓰고, 다른 화면이 같은 일을 이미 하는" 경우만.
- 목표: 위 메뉴 1단계 5개 이하, 전체 메뉴(☰)에 보이는 화면 20개 이하.

2. 합치기·옮기기
- 합친 화면의 옛 주소는 새 위치로 넘겨 준다(리다이렉트, 바로가기 #kim/… 포함). 공유된 링크·상담 링크가 깨지지 않아야 한다.
- src/features/demo/screens.ts(SCREEN_IDS), hub/siteMenu.ts·groups.ts, 투어(tour), 첫 화면 기능 소개, /help "기능 한눈에", 검색 색인을 함께 맞춘다.
- 화면을 지우면 그 화면 전용 컴포넌트·viewModel·문구·e2e도 함께 정리한다. 다른 화면이 쓰는 계산은 남긴다. 팀원이 만든 e2e가 그 화면을 쓰면 새 위치로 고친다(지우지 않음).

3. 확인
- 체험 학생 8명으로 모든 메뉴와 옛 주소를 열어 오류·빈 화면이 없는지 e2e로 확인한다.
- docs/feature-audit.md 맨 위에 전·후 숫자(화면 수, 메뉴 항목 수, 첫 화면에서 핵심 답까지 누르는 횟수)를 적는다.
- docs/decisions.md에 D-020 "기능 합치기·덜어내기"로 기준과 결과를 적는다.

PR 설명: 판정표 요약(유지·합치기·내리기·지우기 개수), 옛 주소 → 새 주소 표, 전·후 화면 캡처는 PR 본문에만(커밋 금지).
```

## V-3

```
feat/come-back 브랜치. 학생이 어차피 고민하는 시기에 사이트가 먼저 할 일을 내밀어 다시 오게 한다. 날짜와 기간은 학사일정·비교과 데이터에 있는 것만 쓰고 지어내지 않는다. 데이터에 없는 시기는 기능을 끄고 결과에 적는다.

1. 시기별 할 일 카드(홈 맨 위, 한 번에 하나)
- 오늘 날짜와 학사일정으로 지금 시기를 고르고, 그 시기에 이 학생에게 맞는 카드 하나를 보여 준다. 근거 데이터와 날짜를 카드 아래 작게.
  - 수강신청 2주 전~기간: "다음 학기에 넣을 과목 ○개 정해 뒀어요" + 대표 로드맵의 다음 학기 과목 목록(과목명·코드·학점, 복사 버튼). 계획이 없으면 "질문 3개로 계획 만들기".
  - 성적 발표 뒤: "이번 학기 성적을 넣으면 졸업까지 남은 학점이 바뀌어요" + 이번 학기 계획 과목을 "들었어요/못 들었어요"로 한 번에 바꾸는 흐름.
  - 트랙변경·다전공 신청 기간: 계획에 트랙 변경이 있는 학생에게만 D-30부터. 7학기면 "마지막 기회일 수 있어요(학사운영팀 확인)".
  - 비교과 모집: 내 트랙·부족한 역량에 맞는 모집 중 프로그램이 있으면 하나.
  - 학기 시작: 이번 학기 계획 달성 목표. 학기 끝: 이번 학기 돌아보기 카드(V-2에서 합친 돌아보기).
- 시기 판단은 lib 함수 하나(currentMoment(today, calendar, student))로 두고 날짜별 테스트를 먼저 쓴다.

2. 이번 주 할 일 3개
- 홈의 결론 문장 아래에 마감이 가까운 순서로 3개(학사일정 신청 기간, 내 할 일, 비교과 마감). 누르면 할 일 화면. 이미 비슷한 구역이 있으면 그것을 고친다(새로 하나 더 만들지 않음).

3. 지난 방문 뒤 바뀐 것
- 브라우저에 마지막 방문 시각을 저장하고(try/catch, 없으면 조용히 생략), 다시 왔을 때 그 사이 바뀐 것을 한 줄로: 새로 열린 신청 기간, 가까워진 마감, 갱신된 학교 자료(src/data/changes/changes.json 기준), 새 비교과 모집. 바뀐 게 없으면 보이지 않는다. 닫기 가능.

4. 캘린더 알림(서버 없이)
- 기존 .ics 내보내기에 내 계획의 마감(트랙변경 신청, 수강신청, 다전공 신청, 비교과 마감)마다 미리 알림(VALARM: 3일 전·당일 아침)을 넣는다. "휴대폰 캘린더에 넣기" 안내(아이폰·안드로이드 한 줄씩)를 할 일 화면에 둔다.
- 웹 푸시는 서버 키가 필요해 이번에는 넣지 않는다. docs에 "로그인 서비스에서 웹 푸시를 붙이는 방법(키는 서버 환경변수, 구독 표 초안)"만 적는다.
- 홈 화면에 추가(PWA) 안내를 처음 방문 두 번째부터 한 번만 보여 준다(닫으면 다시 안 뜸).

5. 재방문 통계(관리자, 센터 3순위)
- 사용 기록(usage_events)에 이미 있는 이벤트로 셀 수 있으면: 기능별 재방문(7일 안에 다시 온 비율), 시기별 카드 누름 수를 관리자 화면 체험 통계에 더한다. 새 표나 마이그레이션이 필요하면 만들지 말고 docs에 SQL 초안만.
- 시기별 카드·이번 주 할 일·바뀐 것 알림을 누를 때 이벤트 이름을 정해 기록한다(개인 정보 없이).

6. 하지 않는 것(docs/decisions.md D-021에 이유와 함께)
- 출석 도장, 연속 방문 기록, 점수·순위, 매일 알림. 학사 서비스와 맞지 않고 알림 피로만 늘린다.

7. 확인
- 날짜를 바꿔 가며(수강신청 주간, 성적 발표 뒤, 트랙변경 기간, 방학) 체험 학생 #kim·#yoon으로 홈 카드가 맞게 바뀌는지 e2e로 확인한다.
- 투어·/help "기능 한눈에"·첫 화면 소개에 새 기능을 한 줄씩 맞춘다.

PR 설명: 시기별 카드 표(시기 · 조건 · 카드 문장 · 근거 데이터), 데이터가 없어 끈 시기, 새 이벤트 이름 목록.
```
