# Hallmark sloplint (AD-2, 2026-12-02)

스킬: `.claude/skills/hallmark`(이미 있던 것, MIT). `node .claude/skills/hallmark/scripts/sloplint.mjs src`, 168개 파일.

| | FAIL | REFLEX | WARN |
|---|---:|---:|---:|
| main(`dd1f381`) | 18 | 2 | 3 |
| AD-1 뒤(AD-2 전) | 15 | 14 | 3 |
| AD-2 뒤 | 13 | 15 | 3 |

- AD-1에서 새로 생긴 FAIL 5개(학기 복도 CSS의 토큰 밖 여백 · 14px · 초점 요소의 그림자 전환)는 AD-1 안에서 고쳤다.
- AD-1 뒤 REFLEX가 는 것은 규칙 판이 `src/styles/tokens.css`의 흰색 토큰(#FFFFFF)을 따로 세기 시작해서다. design.md가 정한 흰 바탕(page · card #FFFFFF)이라 **안 고침**.

## AD-2에서 고친 것
- `RoadmapMap.tsx` 빈 칸의 "–" 글자 → 짧은 선(그림)
- `overflow-x: clip`을 html에만 → html · body 둘 다

## 남은 것(안 고침)
| 찾은 것 | 개수 | 이유 |
|---|---:|---|
| card nested in card | 9 | 대부분 클래스 이름에 `card`(bg-card · text-card)가 들어간 오탐. 실제로 겹친 상자(ReviewPanel · Player)는 구조 변경이라 동결 범위 밖 |
| middle-dot meta string | 4 | 가운뎃점으로 낱말을 잇는 것은 D-029 글 규칙("낱말과 숫자") 그대로 |
| pure #fff | 15 | design.md의 흰 바탕 · 밤 면 위 흰 글자(토큰) |
| section labelled by span/label | 2 | 갤러리 · 입력 화면의 작은 묶음. 제목을 더하면 글자 수가 는다(D-029) |
| success without request | 1 | 비교함은 브라우저 안 계산이라 요청이 없는 게 맞다(오탐) |
