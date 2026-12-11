# UI/UX Pro Max 점검 (AD-2, 2026-12-02)

스킬: `.claude/skills/ui-ux-pro-max`(MIT, nextlevelbuilder/ui-ux-pro-max-skill `ec59711`). 지시문대로 **패턴 · 피할 것 · 배포 전 점검표만** 썼다. 추천 색 · 글꼴은 쓰지 않는다(design.md: 남색 · Pretendard).

```
python3 -I .claude/skills/ui-ux-pro-max/scripts/search.py "student academic planning education" --design-system -f markdown
python3 -I .claude/skills/ui-ux-pro-max/scripts/search.py "fintech trust dashboard" --design-system -f markdown
```

스크립트 안전: `search.py` · `core.py` · `design_system.py`는 표준 라이브러리만 쓰고 스킬 폴더의 CSV만 읽는다. 네트워크 호출 없음. 파일 쓰기는 `--persist`를 줄 때만(이번에는 쓰지 않음).

## 검색 결과에서 가져온 것

| 검색 | 패턴 | 피할 것 | 쓰지 않은 것 |
|---|---|---|---|
| student academic planning education | Hero + 후기 + 행동 유도, 사회적 증거 뒤에 버튼, 돌아가는 목록은 멈춤 · 키보드 · 움직임 줄이기 | 흔한 템플릿, 보여 줄 것 없음 | 분홍 · 금색, Great Vibes · Cormorant(결혼식용 글꼴이 나왔다), 후기 회전 목록(후기 자료가 없고 지어내지 않는다) |
| fintech trust dashboard | 믿음 신호를 눈에 띄게, 경로 고르기, 움직이는 것은 멈춤 · 움직임 줄이기에서 정지 화면 | 느린 화면 | 다크 모드 기본, 초록 강조, IBM Plex Sans |

## 배포 전 점검표

| 항목 | 판정(전) | 판정(후) | 근거 · 고친 것 |
|---|---|---|---|
| 아이콘으로 이모지를 쓰지 않음 | 지킴 | 지킴 | 아이콘은 `src/components/icons.tsx` SVG 하나 |
| 누를 수 있는 것에 손가락 커서 | **어김** | 지킴 | Tailwind v4는 버튼 커서가 기본 화살표. `globals.css`에 `button:not(:disabled), [role=button], summary { cursor: pointer }` |
| 호버 전환 150~300ms | 지킴 | 지킴 | `--duration-fast` 200 · `--duration-base` 250 · `--duration-lift-hover` 200 |
| 글자 대비 4.5:1 | 지킴 | 지킴 | axe 0, Lighthouse 접근성 100 |
| 키보드 초점이 보임 | **어김**(밤 면 위 파란 선 1.9:1) | 지킴 | 짙은 남색 면 위 초점 선은 흰색 |
| 움직임 줄이기 존중 | **어김**(맨 위로 · 로드맵 지도 이동이 부드럽게 스크롤) | 지킴 | `motionMs('base') === 0`이면 바로 이동 |
| 반응형 375 · 768 · 1024 · 1440 | 지킴 | 지킴 | e2e 가로 넘침 검사, Taste consistency 1440 · 1024 · 820 · 768 · 390 |

지킴 4 · 어김 3 · 해당 없음 0 → 고친 뒤 지킴 7.
