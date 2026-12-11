# Hallmark 점검 전(U-2, 2026-11-30)

> 2026-12-04(AH 공개 준비): 팀원 기록이던 체험 학생 세 명을 가상 학생(송바름 `#song`·오누리 `#oh`·임가온 `#lim`)으로 바꾸면서 이 문서의 이름도 새 이름으로 바꿔 적었다. 숫자는 그때의 값이라 지금 학생 값과 다를 수 있다(지금 값은 `docs/scenarios.md`).

- 대상: U-1 결과(`design/hallmark-apply` 9243ca8)를 `npm run build` 뒤 `next start`로 띄운 화면 8개
- 도구: `.claude/skills/hallmark/scripts/sloplint.mjs` v2.0.0, `--render`(puppeteer-core 23 + Playwright Chromium, 저장소 밖에 설치), `--genre modern-minimal --before`. 로그인 전 첫 화면은 `--scope page`, 나머지 7개는 앱 화면이라 `--scope app`(Hallmark flow.md "App screens": 히어로·접힘·화면 글자 수 같은 마케팅 규칙은 건너뜀)
- 정적 점검 범위: `src/app/globals.css`, `src/styles/tokens.css`, `src/components`, `src/features/demo`(틀) + 화면 폴더(landing·home·roadmap·status·navigate·change·extracurricular·consult)
- 렌더 주소: `/`, `/#song`, `/#song/roadmap`, `/#song/status`, `/#song/navigate`, `/#song/change`, `/#song/activities`, `/#song/consult`(체험 학생 송바름)
- 등급: FAIL = Floor(고쳐야 함), REFLEX = 고치거나 이유를 적고 남김, WARN = Finish(F-) 또는 의심(확인 뒤 고치거나 답함). `--before`는 gate 20(CSS 첫 줄 Hallmark 표시)을 세지 않는다. 이 단계 전에는 표시가 없었으므로 실제로는 모든 화면에 Floor 20이 하나 더 있었다

## 화면별 결과

| 화면 | Floor(FAIL) | Reflex | Finish·의심(WARN) |
|---|---|---|---|
| 로그인 전 첫 화면 `/` | 8 | 3 | 2 |
| 홈 `#song` | 10 | 1 | 0 |
| 진로 로드맵 | 14 | 1 | 1 |
| 이수 현황 | 8 | 1 | 0 |
| 졸업 내비 | 9 | 1 | 0 |
| 트랙 바꾸면? | 7 | 0 | 0 |
| 비교과 | 8 | 0 | 1 |
| 상담 | 7 | 1 | 0 |

## 모든 화면에 공통(전역 CSS·공통 부품, 화면마다 7개)

| 게이트 | 등급 | 내용 | 자리 |
|---|---|---|---|
| 4 | Floor | 카드 안 카드: 휴대폰 접힌 상세(MobileFold) 머리 글자의 `text-card` | `src/components/ui.tsx` MobileFold |
| 10a ×2 | Floor | 가이드 투어 밝힘·안내 상자가 `top`·`left`·`width`·`height`를 움직임 | `src/app/globals.css` `.hdh-tour-spot`·`.hdh-tour-bubble` |
| 39a | Floor | 비활성 상태를 opacity 하나로(누름 그림자 층 규칙) | `globals.css` `.hdh-lift:active:not(:disabled)::after` |
| 48 ×2 | Floor | 토큰 밖 색 글자값 `rgb(255 255 255 / …)`(빛 반사), `rgb(0 0 0 / 0.55)`(투어 어둡게) | `globals.css` `.hdh-sheen`, `.hdh-tour-spot` |
| 62 | Floor | 스크립트가 있어야 보이는 숨김(Wrapped 넘긴 카드 `opacity: 0`) | `globals.css` `.hdh-deck-card[data-deck='gone'·'hidden']` |

## 화면마다 더 나온 것

| 화면 | 게이트 | 등급 | 내용 |
|---|---|---|---|
| 첫 화면 | 4 | Floor | 기능 조각 카드 안 "열기" 버튼의 `after:rounded-card`(카드 안 카드로 읽힘) `features/landing/components/Fragments.tsx` |
| 첫 화면 | 39b | Reflex | 주요·보조 버튼 높이 56px(마케팅 화면 44~52) |
| 첫 화면 | 44c·79 | Reflex | 첫 화면 히어로 아래 빈 띠(약 480px), 히어로가 900px 화면의 481px에서 끝남 |
| 첫 화면 | 77, F19 | WARN | 구역 수 2(렌더 시점), 글자 굵기 4가지(400·600·700·800) |
| 홈 | 4 ×2 | Floor | 처음이에요 안내(FirstGuide)의 흰 바탕 테두리 버튼, 알림함 줄 버튼 `rounded-card` |
| 홈 | 49a | Floor | 320px에서 "트랙변경 신청하기(2027.1.18~1.22)"(지금 할 일 문장 버튼)가 두 줄 |
| 홈 | 39b | Reflex | 목록 한 줄 버튼 56px |
| 진로 로드맵 | 4 ×5 | Floor | 자동 배치 스위치 바탕·조건 시트 고르기 칩·추가 학기 칩(`bg-card`), 과목 줄 호버 버튼(`bg-card`) |
| 진로 로드맵 | 40 | Floor | 학기 목표 입력 칸 테두리 1.35:1(`border-dashed border-line`) |
| 진로 로드맵 | 49a | Floor | 320px에서 "이 계획을 내 로드맵으로" 두 줄(버튼 두 개 나란히) |
| 진로 로드맵 | 39b / F25 | Reflex / WARN | 목록 줄 60px / 휴대폰에서 부제(89단어) 숨김 |
| 이수 현황 | 49a | Floor | 320px에서 보기 고르기 "이번 학기 포함" 두 줄 |
| 이수 현황 | 39b | Reflex | 목록 한 줄 56px |
| 졸업 내비 | 4 | Floor | 학기 부담 타임라인: 테두리 상자 안 과목 상자 |
| 졸업 내비 | 62 | Floor | 접힌 펼치기(Collapse) 안 글이 `visibility: hidden`으로 남아 화면 글의 79%가 "숨은 글" |
| 졸업 내비 | 39b | Reflex | 목록 줄 63px |
| 트랙 바꾸면? | - | - | 공통 7개만 |
| 비교과 | 62 | Floor | 접힌 펼치기 안 글 41% |
| 비교과 | F25 | WARN | 휴대폰 접힌 상세(666단어) |
| 상담 | 39b | Reflex | 주제 목록 줄 63px |

## 눈으로 본 것(sloplint가 세지 않는 판단 게이트, design.md "하지 않는 것")

- 검색창의 "Ctrl K"가 테두리 두른 모노 글꼴 키캡(design.md: 키캡·모노 글꼴 없음)
- 제목 위 작은 라벨: 홈 "내 졸업 계획 · 자동 배치 안 기준", 결론 줄(Lead)의 라벨·주의 칩, 졸업 내비 "목표 졸업: 2027-2학기", 첫 화면 기능 소개의 번호 동그라미 + 아이콘
- 가운뎃점으로 이은 정보 줄: 머리의 "송바름 · 3학년 2학기", 처음이에요 안내 "처음이에요 안내 · 1 / 3", 첫 화면 기능 목록 "이름 · 설명"
- 카드 왼쪽 굵은 색 띠: 이수 현황 트랙 카드, 교양 영역, 비교과 역량, 트랙 바꾸면? "지금" 상자, 체험 학생 고르기 줄
- 칠한 상태 칩: 이수한 과목 칩(초록 칠 + 흰 글자), 대표 칩(남색 칠), 수강 중 칩의 장식 점, 상태 색 칩에 아이콘 없음(색만으로 뜻)
- 막대 위 광택 그러데이션과 끝의 흰 광택점, 고리 끝 광택점(design.md: 그러데이션·빛 번짐 없음)
- 그림자를 두른 카드(처음이에요 안내, 첫 화면 기능 조각. design.md: 카드는 선만)
