# 화면 기준 이미지

디자인 변경 항목(`docs/design-changelog.md`)마다 폴더를 하나 두고, 그 변경으로 확정한 화면 이미지를 넣는다.
`D-013/`은 깊이·누르는 반응 전(before-*)과 뒤(after-*), 디자인 갤러리·더보기·포커스(after-*), 움직임 줄이기 상태(reduce-*)의 화면이다(1440·375px). `D-013/l2/`는 입체 움직임(L-2)의 움직이는 순간을 헤드리스 Chrome으로 멈춰 찍은 화면이다(기울기, Wrapped 더미·끌기·넘김 프레임, 로드맵 집어 올리기·놓은 뒤, 과목 자세히, 갤러리, 움직임 줄이기).
`D-012/`는 배치 다듬기 전(before-*)과 뒤(after-*)의 화면이다(이름: 화면-학생-폭.png, 휴대폰 375px·PC 1440px, 맨 위 한 화면). `scripts/layout-check.mts --shots`로 찍었다.
`D-011/`은 색·글꼴·움직임을 더하기 전(before-*)과 뒤(after-*), 움직임 줄이기 상태(reduce-*)의 화면이다(360px·1180px, 김상상 학생).
`D-001/`은 6차 개정 기준 화면이다(휴대폰 6종과 PC 주요 화면 3종). 전체 화면은 `e-Advisor_HDH_와이어프레임_PNG.zip`에 있다.

## 같은 그림 정리(V-1, 2026-11-30)

내용(해시)이 똑같은 이미지는 하나만 남겼다. 남긴 쪽은 README가 직접 가리키는 `intro/`, 그 밖에는 가장 먼저 찍은 단계의 파일이다. 아래 왼쪽 파일을 찾으면 오른쪽 파일을 보면 된다(예: T-3의 before-* = T-2의 after-*).

| 지운 파일(design/screens/…) | 같은 그림(남긴 파일) |
|---|---|
| `D-017/R-3/after-yoon-home-1440.png` | `D-017/R-2/after-yoon-home-1440.png` |
| `D-017/R-3/after-yoon-home-375.png` | `D-017/R-2/after-yoon-home-375.png` |
| `D-017/R-3/after-yoon-roadmap-375.png` | `D-017/R-2/after-yoon-roadmap-375.png` |
| `D-018/T-2/after-kim-home-1440.png` | `D-018/T-1/after-kim-home-1440.png` |
| `D-018/T-2/after-kim-home-375.png` | `D-018/T-1/after-kim-home-375.png` |
| `D-018/T-2/after-park-home-1440.png` | `D-018/T-1/after-park-home-1440.png` |
| `D-018/T-2/after-park-home-375.png` | `D-018/T-1/after-park-home-375.png` |
| `D-018/T-2/after-yoon-home-1440.png` | `D-018/T-1/after-yoon-home-1440.png` |
| `D-018/T-2/after-yoon-home-375.png` | `D-018/T-1/after-yoon-home-375.png` |
| `D-018/T-2/before-kim-home-1440.png` | `D-018/T-1/after-kim-home-1440.png` |
| `D-018/T-2/before-kim-home-375.png` | `D-018/T-1/after-kim-home-375.png` |
| `D-018/T-2/before-none-home-1440.png` | `D-018/T-1/after-none-home-1440.png` |
| `D-018/T-2/before-none-home-375.png` | `D-018/T-1/after-none-home-375.png` |
| `D-018/T-2/before-park-home-1440.png` | `D-018/T-1/after-park-home-1440.png` |
| `D-018/T-2/before-park-home-375.png` | `D-018/T-1/after-park-home-375.png` |
| `D-018/T-2/before-yoon-home-1440.png` | `D-018/T-1/after-yoon-home-1440.png` |
| `D-018/T-2/before-yoon-home-375.png` | `D-018/T-1/after-yoon-home-375.png` |
| `D-018/T-3/after-none-home-375.png` | `intro/intro-none-home-375.png` |
| `D-018/T-3/after-yoon-change-1440.png` | `intro/intro-yoon-change-1440.png` |
| `D-018/T-3/after-yoon-consult-card-1440.png` | `intro/intro-yoon-consult-card-1440.png` |
| `D-018/T-3/after-yoon-home-1440.png` | `intro/intro-yoon-home-1440.png` |
| `D-018/T-3/after-yoon-home-375.png` | `intro/intro-yoon-home-375.png` |
| `D-018/T-3/after-yoon-navigate-1440.png` | `intro/intro-yoon-navigate-1440.png` |
| `D-018/T-3/after-yoon-roadmap-1440.png` | `intro/intro-yoon-roadmap-1440.png` |
| `D-018/T-3/after-yoon-status-1440.png` | `intro/intro-yoon-status-1440.png` |
| `D-018/T-3/before-kim-home-1440.png` | `D-018/T-1/after-kim-home-1440.png` |
| `D-018/T-3/before-kim-home-375.png` | `D-018/T-1/after-kim-home-375.png` |
| `D-018/T-3/before-none-home-1440.png` | `D-018/T-2/after-none-home-1440.png` |
| `D-018/T-3/before-none-home-375.png` | `D-018/T-2/after-none-home-375.png` |
| `D-018/T-3/before-park-home-1440.png` | `D-018/T-1/after-park-home-1440.png` |
| `D-018/T-3/before-park-home-375.png` | `D-018/T-1/after-park-home-375.png` |
| `D-018/T-3/before-yoon-home-1440.png` | `D-018/T-1/after-yoon-home-1440.png` |
| `D-018/T-3/before-yoon-home-375.png` | `D-018/T-1/after-yoon-home-375.png` |
| `D-018/T-4/after-kim-home-1440.png` | `D-018/T-3/after-kim-home-1440.png` |
| `D-018/T-4/after-kim-home-375.png` | `D-018/T-3/after-kim-home-375.png` |
| `D-018/T-4/after-none-home-375.png` | `intro/intro-none-home-375.png` |
| `D-018/T-4/after-park-home-1440.png` | `D-018/T-3/after-park-home-1440.png` |
| `D-018/T-4/after-park-home-375.png` | `D-018/T-3/after-park-home-375.png` |
| `D-018/T-4/after-yoon-home-1440.png` | `intro/intro-yoon-home-1440.png` |
| `D-018/T-4/after-yoon-home-375.png` | `intro/intro-yoon-home-375.png` |
| `D-018/T-4/before-kim-home-1440.png` | `D-018/T-3/after-kim-home-1440.png` |
| `D-018/T-4/before-kim-home-375.png` | `D-018/T-3/after-kim-home-375.png` |
| `D-018/T-4/before-none-home-1440.png` | `D-018/T-3/after-none-home-1440.png` |
| `D-018/T-4/before-none-home-375.png` | `intro/intro-none-home-375.png` |
| `D-018/T-4/before-park-home-1440.png` | `D-018/T-3/after-park-home-1440.png` |
| `D-018/T-4/before-park-home-375.png` | `D-018/T-3/after-park-home-375.png` |
| `D-018/T-4/before-yoon-home-1440.png` | `intro/intro-yoon-home-1440.png` |
| `D-018/T-4/before-yoon-home-375.png` | `intro/intro-yoon-home-375.png` |
| `D-019/U-1/before-kim-home-1440.png` | `D-018/T-3/after-kim-home-1440.png` |
| `D-019/U-1/before-kim-home-375.png` | `D-018/T-3/after-kim-home-375.png` |
| `D-019/U-1/before-none-home-1440.png` | `intro/intro-none-home-1440.png` |
| `D-019/U-1/before-none-home-375.png` | `intro/intro-none-home-375.png` |
| `D-019/U-1/before-park-home-1440.png` | `D-018/T-3/after-park-home-1440.png` |
| `D-019/U-1/before-park-home-375.png` | `D-018/T-3/after-park-home-375.png` |
| `D-019/U-1/before-yoon-activities-1440.png` | `D-018/T-3/after-yoon-activities-1440.png` |
| `D-019/U-1/before-yoon-activities-375.png` | `D-018/T-3/after-yoon-activities-375.png` |
| `D-019/U-1/before-yoon-change-1440.png` | `intro/intro-yoon-change-1440.png` |
| `D-019/U-1/before-yoon-change-375.png` | `D-018/T-3/after-yoon-change-375.png` |
| `D-019/U-1/before-yoon-home-1440.png` | `intro/intro-yoon-home-1440.png` |
| `D-019/U-1/before-yoon-home-375.png` | `intro/intro-yoon-home-375.png` |
| `D-019/U-1/before-yoon-navigate-1440.png` | `intro/intro-yoon-navigate-1440.png` |
| `D-019/U-1/before-yoon-navigate-375.png` | `D-018/T-3/after-yoon-navigate-375.png` |
| `D-019/U-1/before-yoon-roadmap-1440.png` | `intro/intro-yoon-roadmap-1440.png` |
| `D-019/U-1/before-yoon-roadmap-375.png` | `D-018/T-3/after-yoon-roadmap-375.png` |
| `D-019/U-1/before-yoon-status-1440.png` | `intro/intro-yoon-status-1440.png` |
| `D-019/U-1/before-yoon-status-375.png` | `D-018/T-3/after-yoon-status-375.png` |
| `D-019/U-2/after-yoon-consult-375.png` | `D-019/U-1/after-yoon-consult-375.png` |
| `D-019/U-2/after-yoon-roadmap-375.png` | `D-019/U-1/after-yoon-roadmap-375.png` |
| `D-019/U-2/after-yoon-status-375.png` | `D-019/U-1/after-yoon-status-375.png` |
| `D-019/U-2/before-kim-home-1440.png` | `D-019/U-1/after-kim-home-1440.png` |
| `D-019/U-2/before-kim-home-375.png` | `D-019/U-1/after-kim-home-375.png` |
| `D-019/U-2/before-none-home-1440.png` | `D-019/U-1/after-none-home-1440.png` |
| `D-019/U-2/before-none-home-375.png` | `D-019/U-1/after-none-home-375.png` |
| `D-019/U-2/before-park-home-1440.png` | `D-019/U-1/after-park-home-1440.png` |
| `D-019/U-2/before-park-home-375.png` | `D-019/U-1/after-park-home-375.png` |
| `D-019/U-2/before-yoon-activities-1440.png` | `D-019/U-1/after-yoon-activities-1440.png` |
| `D-019/U-2/before-yoon-activities-375.png` | `D-019/U-1/after-yoon-activities-375.png` |
| `D-019/U-2/before-yoon-change-1440.png` | `D-019/U-1/after-yoon-change-1440.png` |
| `D-019/U-2/before-yoon-change-375.png` | `D-019/U-1/after-yoon-change-375.png` |
| `D-019/U-2/before-yoon-consult-1440.png` | `D-019/U-1/after-yoon-consult-1440.png` |
| `D-019/U-2/before-yoon-consult-375.png` | `D-019/U-1/after-yoon-consult-375.png` |
| `D-019/U-2/before-yoon-home-1440.png` | `D-019/U-1/after-yoon-home-1440.png` |
| `D-019/U-2/before-yoon-home-375.png` | `D-019/U-1/after-yoon-home-375.png` |
| `D-019/U-2/before-yoon-navigate-1440.png` | `D-019/U-1/after-yoon-navigate-1440.png` |
| `D-019/U-2/before-yoon-navigate-375.png` | `D-019/U-1/after-yoon-navigate-375.png` |
| `D-019/U-2/before-yoon-roadmap-1440.png` | `D-019/U-1/after-yoon-roadmap-1440.png` |
| `D-019/U-2/before-yoon-roadmap-375.png` | `D-019/U-1/after-yoon-roadmap-375.png` |
| `D-019/U-2/before-yoon-status-1440.png` | `D-019/U-1/after-yoon-status-1440.png` |
| `D-019/U-2/before-yoon-status-375.png` | `D-019/U-1/after-yoon-status-375.png` |
| `K-5/after/activities-kim-375.png` | `D-013/before-activities-kim-375.png` |
| `K-5/after/roadmap-yoon-375.png` | `D-013/before-roadmap-yoon-375.png` |
| `K-5/after/status-yoon-1440.png` | `D-013/before-status-yoon-1440.png` |
| `K-5/after/status-yoon-375.png` | `D-013/before-status-yoon-375.png` |
