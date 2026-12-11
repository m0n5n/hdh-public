# Taste consistency (AD-2, 2026-12-02)

스킬: `.claude/skills/design-taste-frontend`(Leonxlnx/taste-skill `952435f`, MIT). 지시문대로 **원칙과 `scripts/consistency.mjs`만** 넣었다. 사진 묶음(assets 38MB) · start.mjs · effects.mjs · 셰이더는 복사하지 않았다.

스크립트 안전: `consistency.mjs`는 헤드리스 Chrome을 자기 프로필 폴더로 띄워 주어진 주소(같은 출처)만 연다. 바깥으로 보내는 요청 · 저장소 밖 파일 쓰기 없음(결과는 `--out` 폴더). 이 컨테이너는 root라 Chrome에 `--no-sandbox`를 붙이는 작은 실행 파일을 `CHROME_PATH`로 줬다(스킬 파일은 고치지 않음).

```
CHROME_PATH=<chromium --no-sandbox 감싼 것> node .claude/skills/design-taste-frontend/scripts/consistency.mjs http://localhost:3100/ \
  --widths 1440,1024,820,768,390 --profile <임시 폴더> --page software --no-gl-fallback --out <임시 폴더>
```

## 결과(배포 빌드, 체험 학생 없이)

| 화면 | 전 FAIL · WARN | 후 FAIL · WARN | 판정 |
|---|---|---|---|
| 첫 화면 `/` | 309 · 45 | 293 · 44 | FAIL(대부분 집 규칙) |
| 서비스 소개 `/about` | 213 · 24 | 204 · 28 | FAIL(대부분 집 규칙) |
| 사용 가이드 `/guide` | 121 · 44 | 118 · 44 | FAIL(대부분 집 규칙) |

## 고친 것
| 검사 | 전 → 후 | 고친 것 |
|---|---|---|
| focus-visible(맨 위 띠 초점 선 1.93:1) | 9 → 0 | 짙은 남색 면 위 초점 선은 흰색 |
| heading-scale(h3가 h2만큼 큼) | 21 → 5 | 첫 화면 · 서비스 소개 h3 28 → 20px. 남은 5는 숫자 띠(48px, D-024 stat 단계) |
| contrast | 5 → 4 | 바닥 큰 글자 그림 하나는 장식(바닥 표지, D-026) |
| orphan(낱말 하나가 다음 줄로) | 학기 카드 | `text-wrap: pretty` |

## 안 고친 것(design.md와 다른 집 규칙)
| 검사 | 이유 |
|---|---|
| scroll-reveal · hidden-content(IntersectionObserver 없음) | D-022 Reveal. 움직임 줄이기 · 스크립트 없음은 다 보인다 |
| section-height · one-section · hero-screen · fold-action | "구역 = 화면 한 장"은 D-030 첫 화면 길이 목표(7 · 8장)와 반대 |
| section-air · row-lines · container-edges · split-pair · off-grid · stagger · top-stagger | D-022 구역 여백 · 격자, 첫 장면 카드의 일부러 어긋난 배치(W-2) |
| tilt | D-030 학기 복도 3도 원근(1280px 이상) |
| button-styles · same-action · action-repeat | D-026 밤 면 알약 버튼 · 첫 장면 버튼 · 위 메뉴 버튼은 역할이 다르다 |
| visual-caption · card-visual · visual-empty · effect-kind · moment-none | 사진 · 연출 필수 규칙. HDH는 학교 자료 · 계산 결과만 보이고 사진을 쓰지 않는다 |
| spill | 장식 바탕(`hdh-aurora`) 층, 부모가 잘라 보이지 않음(오탐) |
| nav-covers | 맨 위로 버튼이 스크롤 중 글자 위를 지나감. 떠 있는 버튼의 성질 |
| share-meta · skip-link · copy-* | 링크 미리보기 그림은 학교 로고를 쓰지 않으려고 두지 않음. "본문 바로 가기"는 첫 Tab에 있다(오탐) |
