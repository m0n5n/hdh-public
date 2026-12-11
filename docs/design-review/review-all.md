# 리뷰 합본 (AD-2, 2026-12-02)

네 리뷰(`review-uupm.md` · `review-jakub.md` · `review-taste.md` · `review-hallmark.md`)를 한 표로 모았다. design.md · D-024(글자 단계) · AC 글 규칙(D-029)과 부딪히는 것은 "안 고침". 스킬 권고와 design.md가 다르면 design.md를 따른다(`docs/decisions.md` 46).

## 전 · 후 개수

| 리뷰 | 전(AD-1 뒤) | 후(AD-2 뒤) | 비고 |
|---|---|---|---|
| Jakub better-interface(화면 7곳) | 높음 5 · 중간 18 · 낮음 18 | 높음 0 · 중간 6 · 낮음 9 | 남은 높음 1(320px 탭)은 D-028이라 "안 고침"으로 셈에서 뺌. 남은 중간은 구조 변경(컴포넌트 안 계산 등) · 규칙 그대로 |
| UI/UX Pro Max 점검표 7 | 지킴 4 · 어김 3 | 지킴 7 · 어김 0 | `review-uupm.md` |
| Taste consistency(/ · /about · /guide × 5폭) | FAIL 309 · 213 · 121 / WARN 45 · 24 · 44 | FAIL 293 · 204 · 118 / WARN 44 · 28 · 44 | 고칠 대상(초점 선 · h3 크기 · 대비)은 0. 남은 FAIL은 Taste의 집 규칙(구역 = 화면 한 장, 스크롤 등장 금지, 사진 필수 등)이 D-022 · D-030과 달라 "안 고침" |
| Hallmark sloplint(src 168파일) | FAIL 15 · REFLEX 14 · WARN 3 | FAIL 13 · REFLEX 15 · WARN 3 | 남은 것은 design.md 흰 바탕 · D-029 가운뎃점 · 오탐 |
| axe(e2e) | 0 | 0 | |
| interface-review(되돌아간 것) | | 0 | e2e 368건(건너뜀 37) 통과, 시연 투어 단계 위치 검사 포함 |

화면 글자 수(`npm run text-budget`, 로그인 전 첫 화면): 955 → 892자, 첫 화면 PC 183 → 169 · 휴대폰 137 → 123. 비교과 화면은 386 → 394자로 보이는데, AD-2는 비교과 화면의 문구 · 구조를 고치지 않았다. 잰 시각이 한국 시간으로 12월 3일로 넘어가 날짜에 따라 고르는 모집 목록이 바뀐 것으로 본다(확인 필요).

Lighthouse 휴대폰 성능 66 → 66, 접근성 100 → 100(`docs/measure/landing-AD.md`).

## 표

| 화면 | 찾은 것 | 스킬 | 심각도 | 고침 여부(이유) |
|---|---|---|---|---|
| 휴대폰 전체 | 아래 탭이 키보드 초점 · 앵커 이동을 가림 | Jakub interface | 높음 | 고침: `html:has([data-bottom-tabs-on])`에 `scroll-padding-bottom`(56px + 안전 영역 + 16px). 시연 투어의 가운데 맞춤도 이 여백을 뺀다 |
| 홈 · 로드맵 | 맨 위로 · 지도 이동이 움직임 줄이기에서도 부드럽게 스크롤 | Jakub motion · UUPM | 높음 | 고침: `motionMs('base') === 0`이면 바로 이동 |
| 로드맵 | 과목 줄 왼쪽 띠 · 지도 이수구분 점이 색만으로 뜻 | Jakub colors | 높음 | 고침: 화면 낭독기용 이름(띠 "융합보안학과 전공선택", 점 "전공필수") |
| 첫 화면 | 복도 과목 이름 잘림 · 칩 · 문 글자 끊김 | Jakub typography | 높음 | 고침(AD-1): 1280px 미만 두 줄 · 이상 한 줄 + 꺼내면 끝까지, `whitespace-nowrap` · `break-keep`, AD-2에서 `text-wrap: pretty` |
| 휴대폰 320 | 탭 줄 셋째 탭이 단서 없이 가려짐 | Jakub layout | 높음 | 안 고침: D-028 "탭 한 줄"(가로로 넘김) 구조. 320px은 지원 하한, 넘기면 보인다 |
| 첫 화면 | 복도가 화면에 들어와야 그려져 키보드가 건너뜀 | Jakub interface | 중간 | 고침(AD-1): 복도는 처음부터 그림 |
| 첫 화면 | 자주 묻는 질문 · 기능 접기 화살표가 360° 돎 | Jakub motion | 중간 | 고침: `rotate-180` 클래스를 빼고 전역 `[aria-expanded=true] .hdh-chevron` 하나로 |
| 가이드 | 코치 말풍선이 열려도 초점 그대로 | Jakub interface | 중간 | 고침: 읽는 단계는 "다음" 버튼으로 초점(누르는 단계는 그대로) |
| 가이드 | h1 20px < h2 28px | Jakub typography · Taste heading-scale | 중간 | 안 고침: D-028 화면 머리의 작은 h1(모든 화면 같은 규칙) |
| 첫 화면 · 서비스 소개 | h3가 h2와 같은 28px | Jakub typography · Taste heading-scale | 중간 | 고침: h3 `text-title` → `text-section`(20px, D-024 단계 안) |
| 첫 화면 | 핵심 기능 칸에 같은 이름 · "체험 학생 … 계산했어요" 5번 | Jakub writing | 중간 | 고침: 번호 머리글 뺌(AD-1), "체험 학생" 줄은 첫 조각에만 |
| 휴대폰 | 16px보다 작은 입력 칸(iOS 확대) | Jakub typography | 중간 | 고침: 767px 이하 입력 칸 `max(16px, 1em)` |
| 로드맵 | 과목 줄 `max-h-16`이 두 줄을 자름 | Jakub layout | 중간 | 고침: 최대 높이 뺌 |
| 홈 | "지금 할 일" 밑줄 대비 1.21:1 | Jakub colors | 중간 | 고침: `decoration-field`(3.56:1) |
| 이수 현황 등 | ⓘ · 출처 배지가 32px | Jakub ui | 중간 | 고침: 보이는 크기는 그대로, 누르는 자리 44px(`.hdh-hit`) |
| 이수 현황 | 다 채움 체크에 이름 없음 | Jakub a11y | 중간 | 고침: `label={ko.ui.filled}`("채움") |
| 상담 | 고른 줄이 옅은 바탕만으로 표시 | Jakub colors | 중간 | 고침: 고른 줄에 남색 테두리(다른 줄은 투명 테두리로 크기 그대로) |
| 모든 화면 | 누를 수 있는 것에 손가락 커서 없음 | UUPM 점검표 | 중간 | 고침: `button` · `[role=button]` · `summary` 커서 |
| 맨 위 띠 · 밤 면 | 초점 선 대비 1.93:1 | Taste focus-visible · UUPM | 높음 | 고침: 짙은 남색 면 위 초점 선은 흰색 |
| 첫 화면 | 학기 카드 · 행동 유도 화살표의 `:hover`가 터치에서 남음 | Jakub motion | 낮음 | 고침: `@media (hover: hover)` 안으로 |
| 첫 화면 | 더 있어요의 "D-7"은 계산하지 않은 숫자 | Jakub writing | 낮음 | 고침: 달력 그림(숫자를 지어내지 않음) |
| 로드맵 | 빈 칸의 "–" 글자 | Hallmark | 낮음 | 고침: 짧은 선 그림 |
| 모든 화면 | `overflow-x: clip`이 html에만 | Hallmark | 낮음 | 고침: body에도 |
| 로드맵 · 상담 · 이수 현황 | 컴포넌트 안 계산 · 문장 조립 | Jakub 구조 | 중간 | 안 고침: 동결 직전 구조 변경은 위험. 계산 결과는 같다. 1/4 뒤 정리 후보 |
| 상담 | 탭을 바꿔도 문서 제목 그대로, 공유 링크 글이 주소 | Jakub interface | 중간 | 안 고침: 탭 구조 · 문구 변경(동결 범위 밖) |
| 상담 | finderTitle · sub 문구 | Jakub writing | 중간 | 안 고침: D-029 글자 수 기준 안 |
| 로드맵 | 점검판 비활성 버튼 초점 | Jakub interface | 중간 | 안 고침: 비활성 버튼이 초점을 받지 않는 것은 브라우저 기본 |
| 첫 화면 · 소개 · 가이드 | 구역 하나 = 화면 한 장, 첫 장면 = 첫 화면, 구역 사이 선 금지, 2단 위 맞춤 | Taste section-height · one-section · hero-screen · section-air · split-pair · row-lines · container-edges | (FAIL) | 안 고침: D-022 · D-030(구역 여백 112px, 첫 화면 길이 목표)와 다름 |
| 첫 화면 · 소개 · 가이드 | 스크롤 등장 연출 금지 | Taste scroll-reveal | (FAIL) | 안 고침: D-022 Reveal(움직임 줄이기 · 스크립트 없음은 다 보임) |
| 첫 화면 | 줄 전체 3D 기울기 | Taste tilt | (FAIL) | 안 고침: D-030 학기 복도(3도, 1280px 이상) |
| 첫 화면 · 가이드 | 한 화면 버튼 모양 셋, 그림 아래 설명 줄 | Taste button-styles · visual-caption | (FAIL) | 안 고침: D-026 밤 면 알약 버튼, 학교 자료 출처 줄(원칙 4) |
| 첫 화면 · 소개 | 장식 바탕(`hdh-aurora`)이 칸 밖으로 | Taste spill | (FAIL) | 안 고침: 장식 층, 부모가 `overflow: hidden`이라 보이지 않음(오탐) |
| 첫 화면 | 움직임 줄이기에서 학기 카드의 "n과목 · n학점"이 숨음 | Taste hidden-content | (FAIL) | 안 고침: 연출이 아니라 꺼내기(누르기 · 초점)로 보는 정보. 움직임 줄이기와 상관없다 |
| 모든 화면 | 순수 흰색 · 가운뎃점 메타 줄 · card 안 card | Hallmark REFLEX · FAIL | 낮음 | 안 고침: design.md 흰 바탕, D-029 글 규칙, 클래스 이름 오탐(`review-hallmark.md`) |
| 모든 화면 | 움직임 시간 다섯 가지(100 · 200 · 250 · 300 · 500ms) | Jakub motion "3가지 이하" | 낮음 | 안 고침: design.md D-018 값(토큰 값 변경 금지) |

## 고친 것 열 가지(가장 큰 것부터)

1. 휴대폰 아래 탭이 키보드 초점 · 앵커 이동을 가리던 것
2. 움직임 줄이기에서도 부드럽게 스크롤하던 맨 위로 · 로드맵 지도
3. 로드맵 띠 · 점의 색만으로 전하던 뜻(화면 낭독기 이름)
4. 짙은 남색 면 위 초점 선 대비(1.93:1 → 흰 선)
5. 접기 화살표가 360° 돌던 것(펼쳐도 아래를 가리킴)
6. 32px ⓘ · 출처 배지의 누르는 자리 44px
7. h3가 h2와 같던 크기(첫 화면 · 서비스 소개)
8. 핵심 기능 칸의 되풀이(번호 머리글, "체험 학생" 줄 다섯 번)
9. 손가락 커서 · 16px 입력 칸 · 상담 고른 줄 테두리 · 밑줄 대비
10. 코치 말풍선 초점, 다 채움 체크 이름, 학기 카드 호버(터치)
