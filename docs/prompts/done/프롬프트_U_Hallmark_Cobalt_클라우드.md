# 프롬프트 U (클라우드용): Hallmark 스킬 설치 + Cobalt 테마를 우리 느낌으로 적용 (2026-11-30)

T(수상 준비) PR이 모두 main에 머지된 뒤에 돌립니다. 예상 3시간 30분~4시간 30분, 브랜치 2개.

결정(문선, 2026-11-30): Hallmark(github.com/nutlope/hallmark, MIT)의 50개 테마 중 Cobalt("A clean developer tool with one electric blue")를 쓴다. 단 지금 느낌을 지키는 조건으로:
- 글꼴은 Pretendard 그대로(테마 글꼴은 한글이 없음)
- 주색은 테마의 선명한 파랑 대신 지금 남색 그대로
- 예시(Relay)의 ASCII 문자 배경 같은 개발자용 장식은 쓰지 않음
- 가져오는 것: 흰 바탕·아주 옅은 회색 면, 넉넉한 여백, 굵은 큰 제목 + 작은 회색 본문의 글자 위계, 강조 버튼 하나, 얇은 테두리, 검색창·표·목록 같은 부품의 정돈된 모양
- D-017 홈페이지형 틀(위 메뉴·경로·바닥), T의 "내 졸업 계획 3문장"·첫 화면 기능 소개, D-016(같은 숫자 한 번)은 그대로

| 차례 | 하는 일 | 예상 시간 |
|---|---|---|
| U-1 | Hallmark 스킬을 저장소에 설치, Cobalt를 우리 조건으로 옮긴 design.md(잠금), 토큰 반영 | 90~120분 |
| U-2 | 주요 화면에 적용(/hallmark redesign, 레이아웃·기능 유지), sloplint 점검·고치기, 전·후 비교 | 120~150분 |

## 연속 실행(클라우드)

```
이 세션은 Claude Code 클라우드 세션이야. 저장소 m0n5n/hdh만 보여. 아래 순서를 혼자 끝까지 진행해 줘. 중간에 나에게 묻지 말고, 정해야 할 게 생기면 더 단순하고 되돌리기 쉬운 쪽으로 정한 뒤 결과 문서에 "내가 정한 것"으로 적어 줘.

0. main에서 npm ci 뒤 npm test, npm run typecheck, npm run lint, npm run build가 통과하는지 먼저 본다.
1. 이 파일의 U-1 → U-2 코드 블록을 차례로 진행한다. 맨 위 "결정"을 모든 단계에 적용한다.
- 브랜치: U-1은 main에서, U-2는 U-1 브랜치에서 만든다. 단계마다 네 가지 검사(e2e는 가능하면)가 통과하면 커밋·푸시한다. main에 직접 푸시하거나 머지하지 않는다.
- PR: gh api(REST, POST /repos/m0n5n/hdh/pulls)로 base main인 PR을 만들고 설명 맨 위에 "머지 순서 n번째, 앞 PR #○ 다음에 'Create a merge commit'으로 머지"를 적는다.
- 실패하면 30분 고쳐 보고, 못 고치면 브랜치 이름 끝에 -wip를 붙여 푸시만 하고 멈춘다.
- 다른 사람의 열린 PR과 브랜치는 건드리지 않는다. src/data/changes/changes.json은 맨 끝에 한 줄만 더하고 PR 직전에 origin/main을 합친다.
- docs/작업결과-클라우드.md 맨 위 오늘 날짜 구역을 단계마다 갱신해 커밋·푸시한다.

지킬 것: 비밀 값 금지, 실제 학생 정보 금지, 남의 로고·그림·글꼴 파일 금지(Hallmark 예시 화면·사진도 넣지 않음), 커밋 이메일 GitHub noreply, 강제 푸시·main 직접 푸시 금지, 브랜치·태그 삭제 금지.
```

## U-1

```
chore/hallmark-cobalt 브랜치.

1. 설치
- 저장소 루트에서 `npx skills add nutlope/hallmark --agent claude-code`(-g 없이, 이 저장소에만)로 설치한다. 네트워크로 안 되면 github.com/nutlope/hallmark를 받아 `node skills/hallmark/scripts/install.mjs`로 저장소의 .claude/skills/hallmark에 넣는다. 둘 다 안 되면 멈추고 결과 문서에 적는다.
- 설치된 스크립트(sloplint.mjs, theme.mjs, install.mjs 등)를 읽어 외부로 데이터를 보내거나 저장소 밖 파일을 고치는 동작이 없는지 확인하고 PR에 한 줄로 적는다. LICENSE(MIT) 파일을 함께 둔다.
- puppeteer-core·Chrome이 없으면 sloplint --render는 건너뛰고 정적 점검만 쓴다(PR에 적기).

2. Cobalt를 우리 조건으로 옮기기
- .claude/skills/hallmark/references/themes/의 Cobalt 파일을 읽고, 위 "결정"대로 바꾼 값을 저장소 루트 design.md에 쓴다. 맨 위에 locked 표시(Hallmark가 다른 테마를 고르지 않게), 출처 "Hallmark Cobalt 기반, 글꼴 Pretendard·주색 남색·장식 제외로 조정".
- design.md 내용: 색(남색 주색 1, 회색 단계, 면 색, 상태 색), 글꼴(Pretendard, 굵기), 글자 단계, 여백 단위, 모서리, 테두리·그림자, 버튼·검색창·표·목록·구역·위 메뉴·바닥 부품 규칙, 하지 않는 것(ASCII 배경, 색 한 단어 제목, 제목 위 작은 대문자 라벨 등 Hallmark Reflex 목록).
- design/tokens.json·tokens.css를 design.md와 맞춘다. 대비 검사 스크립트·디자인 토큰 테스트를 갱신한다. 화면 코드는 이 단계에서 거의 건드리지 않는다(토큰으로 바뀌는 만큼만).
- docs/design-changelog.md에 D-019(Hallmark Cobalt 기반 정돈)를 적는다.
- PC 1440·휴대폰 375에서 홈·진로 로드맵·이수 현황·로그인 전 첫 화면 전·후 스크린숏.
```

## U-2

```
design/hallmark-apply 브랜치. design.md(잠금)를 지키며 Hallmark로 주요 화면을 다듬는다.

1. 점검 먼저: `node .claude/skills/hallmark/scripts/sloplint.mjs`(가능하면 --render)를 빌드 결과나 개발 서버의 주요 화면에 돌려 Floor·Reflex·Finish 결과를 표로 남긴다(docs/hallmark/audit-before.md).
2. 다듬기: /hallmark redesign을 화면 단위로 쓰되 "keep the layout"(레이아웃 유지, 표현만)으로. 순서: 로그인 전 첫 화면 → 홈 → 진로 로드맵 → 이수 현황 → 졸업 내비 → 트랙 바꾸면? → 비교과 → 상담. 각 화면 전에 sloplint --before, 후에 --kept로 링크·입력·버튼·제목이 빠지지 않았는지 확인한다. Next.js 컴포넌트·토큰을 고치는 방식으로 하고, 별도 HTML 페이지를 새로 만들지 않는다.
3. Floor(대비·포커스·움직임 줄이기·지어낸 사실·휴대폰 깨짐)는 0개가 될 때까지 고친다. Reflex는 고치되, 이유가 있어 남기는 것은 docs/hallmark/decisions.md에 이유를 적는다.
4. 점검 다시: docs/hallmark/audit-after.md에 전·후 표. axe·e2e·측정 스크립트(P-5)도 다시 돌려 전·후 숫자.
5. 화면별 전·후 스크린숏(PC·휴대폰)을 PR에, 바뀐 점 표.
