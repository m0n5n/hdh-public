# 휴대폰 성능: 고친 뒤 (AF-1, 2026-12-04)

> 2026-12-04(AH 공개 준비): 팀원 기록이던 체험 학생 세 명을 가상 학생(송바름 `#song`·오누리 `#oh`·임가온 `#lim`)으로 바꾸면서 이 문서의 이름도 새 이름으로 바꿔 적었다. 숫자는 그때의 값이라 지금 학생 값과 다를 수 있다(지금 값은 `docs/scenarios.md`).

재는 법은 `mobile-perf-before.md`와 같다(Lighthouse 12 휴대폰 기본 프리셋, 세 번 가운데 값, `perf/mobile` 배포 빌드). 원자료: `mobile-perf-after.json`. 다시 재는 명령은 `scripts/measure-mobile.mts` 맨 위 주석.

| 화면 | 성능 전 → 후 | 세 번(후) | LCP 전 → 후 | TBT(ms) 전 → 후 | CLS | JS(KB) 전 → 후 |
|---|---|---|---|---|---|---|
| / (처음 방문자) | 66 → **77** | 77 · 81 · 76 | 3.9 → 4.4초 | 979 → **324** | 0 | 532 → **310** |
| / (체험 학생) | 48 → 49 | 49 · 49 · 49 | 7.9 → 8.1초 | 1866 → 1639 | 0 | 767 → 764 |
| /about | 54 → **69** | 69 · 66 · 69 | 6.5 → 5.3초 | 1040 → **418** | 0 | 525 → **303** |
| /guide | 54 → **83** | 83 · 70 · 83 | 6.5 → 3.0초 | 1054 → **436** | 0 | 530 → **306** |
| /roadmap | 62 → 61 | 61 · 59 · 63 | 3.7 → 4.1초 | 1897 → 1441 | 0 | 787 → 784 |
| /status?tab=requirements | 59 → 61 | 67 · 61 · 58 | 4.6 → 4.2초 | 1285 → 1387 | 0 | 808 → 808 |
| /activities | 57 → 62 | 64 · 59 · 62 | 4.4 → 3.8초 | 1645 → 1607 | 0 | 808 → 807 |
| /consult | 66 → 70 | 72 · 70 · 68 | 3.7 → 3.5초 | 1128 → **875** | 0 | 615 → 619 |

CSS 53KB, 글꼴 237~407KB(Pretendard 동적 조각, 화면에 쓴 글자 조각만 받음)는 전과 같다. INP는 한 번 열기 측정에서 잴 수 없어 적지 않았다.

## 목표와 비교

| 목표 | 결과 |
|---|---|
| 성능 90(최소 85) | **못 닿음.** 가장 좋은 곳 /guide 83, 처음 방문자 / 77. 로그인 뒤 화면 49~70 |
| LCP ≤ 2.5초 | 못 닿음(3.0~8.1초) |
| TBT ≤ 200ms | 못 닿음. 처음 방문자 화면은 324~436ms(전 979~1054ms), 로그인 뒤 875~1639ms |
| CLS ≤ 0.05 | 맞음(모두 0) |
| 처음 방문자 첫 JS ≤ 170KB(gzip) | 못 닿음: 약 330KB(배포 빌드 HTML이 바로 부르는 스크립트 기준, `npm run perf-budget`) |
| 그 밖 화면 첫 JS ≤ 250KB | 못 닿음: 545~797KB |

## 한 일

1. **처음 방문자 화면은 교육과정 없이 그린다**(`src/features/demo/LiteProvider.tsx`, `Shell.tsx`의 `Root`). /, /about, /guide를 저장한 체험 세션 · 내 정보 · 바로가기(#song 등)가 없는 사람이 열면 주소와 빌드 때 센 기준 값(`siteBasis.server.ts`: 규칙 갱신일 · 적용 학번 · 기본 학생 입학 연도)만으로 그린다. 체험 시작 · 다른 화면으로 가기 · 주소 끝 바로가기를 하면 그때 전체 체험 상태(`FullApp.tsx`)를 불러와 같은 일을 다시 한다. 계산은 전과 같은 함수라 숫자는 같다(`e2e/single-source.e2e.ts` "첫 화면 미리보기 카드 · 졸업 문 = 송바름 홈" 통과).
2. **체험 상태 파일 나누기**: 화면 71곳이 `useApp`과 타입만 쓰므로 그것들을 `features/demo/appContext.ts`(자료를 읽지 않음)로 옮겼다. `state.tsx`는 그대로 다시 내보낸다.
3. **사용 가이드의 장면 무대는 재생할 때 받는다**(`features/guide/player/Player.tsx`, `next/dynamic`, 그동안 자리 표시).
4. **같은 일을 반복하지 않게**: 학교 날짜(`lib/calendar/today.ts`)는 서울 시간이면 Intl 없이 셈(1988년 뒤 서머타임 없음, 테스트로 Intl과 같음 확인), 날짜 형식기는 한 번만 만든다. 교양 영역별 가장 싼 과목(`lib/engine/liberal.ts`)과 진로 키워드 정리(`lib/career`)는 한 번만 센다. 결과는 같다(`npm test` 전체 통과).
5. **첫 그리기에서 레이아웃을 다시 재지 않게**: 폭 재기(`components/motion.tsx`)와 머리 막대 첫 스크롤 확인(`SiteFrame.tsx`)은 다음 프레임(requestAnimationFrame)에서.
6. **성능 예산**: `npm run perf-budget`(`scripts/perf-budget.mts`)가 배포 빌드의 화면마다 처음 받는 JS(gzip)를 세고 예산을 넘으면 실패한다. CI의 test 작업이 빌드 뒤에 돌린다. 예산은 지금 값에서 더 무거워지지 않게 막는 값(처음 방문자 화면 350KB, 그 밖 830KB)이고, 목표 170 · 250KB는 `TARGET_KB`로 적어 두었다.

이미 되어 있던 것: 서비스 워커 캐시는 빌드 버전 이름을 쓴다(`public/sw.js`, 새 빌드면 옛 캐시를 지움). 글꼴은 저장소 파일 · 글자 조각(unicode-range) · `font-display: swap` · 크기 맞춘 대체 글꼴(CLS 0). 화면 밖 움직임은 IntersectionObserver로 멈추고, 휴대폰(거친 포인터)에서는 기울기 · 빛 효과를 켜지 않는다(`components/motion.tsx`, AE-3).

## 번들 분석: 처음 받는 JS 청크 상위 15개(gzip)

처음 방문자 /, 체험 학생 / · /roadmap · /status?tab=requirements를 차례로 열며 받은 스크립트(소스맵 빌드, 휴대폰 390×844). 큰 모듈은 원본 크기.

| # | 청크 | KB | 안의 큰 모듈 |
|---|---|---|---|
| 1 | 3i1gf8c8pro2l.js | 114 | `data/curriculum/course-style.json` 435KB, `data/extracurricular/sessions.json` 53KB, `lib/roadmap/auto-plan.ts` 33KB |
| 2 | 1krol0za2zdfx.js | 72 | `react-dom` 611KB, Next 라우터 |
| 3 | 01zl93tfbiakj.js | 71 | `data/extracurricular/operated.json` 552KB |
| 4 | 1ybf1l8nd1-aq.js | 61 | `content/ko.ts` 176KB, `data/guide/features.json` |
| 5 | 1_lut8djkoa8-.js | 59 | `data/curriculum/catalog.json` 262KB, `data/extracurricular/programs.json` 129KB |
| 6 | 3sq1i93jb66fm.js | 43 | Next 클라이언트(segment-cache · scheduler · render-tree) |
| 7 | 2vlqrp1pdx5pp.js | 42 | `lib/curriculum/schema.ts`, `data/curriculum/common.json`, `lib/curriculum/load.ts` |
| 8 | 1r5duej55ns48.js | 34 | `data/certifications/certifications.json` 170KB |
| 9 | 3tdj_-de1w8b3.js | 31 | `zod` v4 |
| 10 | 08c6rmbdts96v.js | 26 | `features/roadmap/components/Roadmap.tsx` · `RoadmapMap.tsx` · `AutoPlan.tsx` |
| 11 | 38qyh51t2dp9e.js | 24 | `features/home/viewModel.ts`, `features/status/boardViewModel.ts`, `features/summary/viewModel.ts` |
| 12 | 2rb4colqo73vk.js | 20 | `features/roadmap/checkPanel.ts`, `components/site.tsx` |
| 13 | 3zs1-qjkqqa48.js | 19 | `features/extracurricular/viewModel.ts`, `lib/entry/parse-transcript.ts`, 캘린더 |
| 14 | 2w2673dhxwk83.js | 19 | `data/changes/changes.json`, `features/hub/groups.ts` |
| 15 | 1-g99-1rn51jz.js | 17 | 해외 · 학점 출처 화면, `features/roadmap/map.ts` |

처음 방문자 /는 교육과정 · 비교과 · 자격증 자료 청크를 받지 않는다(약 330KB, react-dom · Next · 화면 문구 · zod · 첫 화면 조각).

## 남은 큰 덩어리와 못 닿은 까닭

- **로그인 뒤 화면은 자료를 모두 받고 브라우저에서 검사한다.** 체험 상태가 교육과정 · 과목 성격표 · 비교과 · 자격증 자료를 한꺼번에 읽고 zod로 검사한다(4배 느린 CPU에서 300~400ms, CSP에 `unsafe-eval`이 없어 zod의 빠른 길이 꺼짐). 받는 데만 느린 4G로 3~4초다. 고치려면 ① 빌드 때 검사 · 정리한 자료를 만들어 브라우저 검사를 없애고 ② 화면마다 필요한 자료만 나눠 받게 해야 한다. 계산 모듈의 자료 읽기(`loadCurriculum` 등이 동기)를 바꾸는 큰 일이라 이번에는 하지 않았다.
- **과목 성격표(`course-style.json`, 114KB gzip)**: 로드맵 초안(`lib/roadmap/draft.ts`)이 공부 방식을 고른 학생만 쓰지만 정적으로 가져와 모두 받는다.
- **운영 기록(`operated.json`, 71KB gzip)**: 화면은 이미 필요할 때 불러오지만(`OperatedLog.tsx`) 통합 검색 자료(`features/search/data.ts`)가 정적으로 가져온다.
- **화면 문구 `content/ko.ts`(61KB gzip)**: 모든 화면 문구가 한 파일이라 처음 방문자도 모두 받는다. 화면별로 나누면 170KB에 가까워진다.
- **react-dom · Next(약 115KB)**: 줄일 수 없다. 170KB 목표의 3분의 2.
- 처음 방문자 / LCP(4.4초)는 첫 장면 제목이 클라이언트에서 그려져서다(DemoShell이 `ClientOnly`). 서버에서 첫 장면을 그리려면 체험 상태 없는 첫 화면 구조가 필요하다(결정 기록 "휴대폰 성능" 참고).

## D-038 (2026-12-22): 큰 자료를 나중에 받기

재는 법: 로컬 배포 빌드, 390×844, CPU 4배 느리게, 내려받기 1.6Mbps · 지연 150ms, 캐시 없음. 체험 학생 송바름으로 **핵심 카드가 보일 때까지**의 시간을 세 번씩 쟀다(Lighthouse 점수가 아니다).

| 화면 | 전(ms) | 뒤(ms) | 가운데 값 차이 |
|---|---|---|---|
| 홈 `/#song` | 7935 · 7764 · 7854 | 7186 · 6968 · 7272 | −0.67초 |
| 로드맵 `/roadmap` | 6510 · 6595 · 6633 | 6355 · 6552 · 6152 | −0.24초 |
| 졸업요건 `/status` | 6507 · 6711 · 6363 | 6262 · 5965 · 5838 | −0.54초 |

처음 받는 JS: 로드맵 818 → 742KB, 졸업요건 811 → 701KB.

- 한 일: 비교과 운영 기록(`operated.json`)과 수업 스타일(`course-style.json`)을 읽는 파일을 계산과 나누고(`operated-data.ts`, `style-data.ts`), 홈과 로드맵은 "목표 준비" 숫자만 나중에 채운다(`features/career/usePackageData.ts`). 졸업요건 화면이 홈 전체를 함께 받던 것을 끊었다(`CycleChecklist.tsx`). 홈 묶음은 체험 상태와 동시에 받는다(`loadHomeHub.ts`).
- 남은 것: 여전히 6~7초다. 나머지는 첫 묶음(React · Next · 문구 약 330KB), 교육과정 자료, 브라우저에서 하는 자료 검사와 첫 계산이다. 줄이려면 자료 검사를 빌드 때로 옮기거나 학생에게 필요한 단위만 받게 해야 해서 동결 뒤 과제로 남긴다.
