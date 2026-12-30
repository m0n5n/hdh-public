# 트랙 관련 자격증 데이터

비교과와 역량 화면의 "트랙 관련 자격증" 카드가 쓰는 데이터예요. 원본은 `src/data/certifications/certifications.json`이고, **손으로 고치지 않아요**. 아래 입력 세 개를 고친 뒤 스크립트로 다시 만들어요.

## 무엇이 어디에서 오나요

| 내용 | 출처 | 파일 |
|---|---|---|
| 트랙·학과마다 관련 자격증 | 학교 트랙·학과 소개 페이지의 "직무역량·기본역량 관련 자격"(원문 그대로) | `scripts/certifications/pages.json` |
| 페이지 표기 → 자격증 | 사람이 정한 대응표. 묶음 표기("정보처리기사/산업기사")는 나누고, 자격증이 아닌 표기("포토샵", "공인영어성적", 종목 없는 "산업기사")는 이유와 함께 뺀다 | `scripts/certifications/aliases.json` |
| 자격증 정보와 시험 일정 | 시행기관 공지(큐넷, 금융투자협회, 데이터자격검정 등). 회차마다 `_source` | `scripts/certifications/meta.json` |

- 트랙과 자격증의 대응은 학교가 페이지에 적은 것만 써요. 우리가 "이 트랙에 맞을 것 같은" 자격증을 더하지 않아요.
- 폐지됐거나 찾지 못한 자격, 시행기관·신청 사이트를 확인하지 못한 자격은 데이터에 넣지 않고, 그 표기를 단위의 `unmatched`에 이유와 함께 남겨요.
- 큐넷 정기 시험(기사·산업기사, 기능사, 기술사)은 종목마다 회차가 같아서 `groups`에 한 번만 적고, 일부 회차에만 시험이 있는 종목은 `scheduleRounds`로 골라요.
- 원자료와 맞춰 보지 못한 자격은 `meta.json`에 `"review": "needs-check"`와 `_unverified`(무엇을 어디서 확인할지)를 적어요. 데이터에는 `status: "needs-check"`로 들어가고 화면에는 보이지 않아요. 확인되면 `review`를 `"verified"`로 바꾸고 다시 만들어요.
- 시험 없이 과목 이수로 받는 자격(정사서 2급, 한국어교원 2급 등)은 `route: "coursework"`예요. 화면에는 "시험 없이 과목 이수로 받아요"로 나와요.
- 자격마다 `checkedAt`(원문과 마지막으로 맞춰 본 날)을 적을 수 있어요. 비우면 `meta.json`의 `checkedAt`이 들어가요. 카드 "자세히"에 이 날과 공식 안내 링크가 보이고, `review: "verified"`인데 `_unverified`가 남아 있으면 "확인 필요" 표시가 붙어요.
- 이름이 바뀐 자격은 옛 이름·학교 표기를 `aliases`에 적어요(다른 자격 이름과 겹치면 데이터 검사가 멈춰요). 검정 중단을 시행기관 원문으로 확인했으면 `discontinued: { "_source": 원문 주소, "checkedAt": 확인한 날 }`을 적어요. 데이터에는 남고 학생에게 추천하지 않아요.
- 확인 기록과 사람이 볼 목록은 `docs/certifications-check.md`에 있어요.
- 일정은 필기(1차) 원서 접수와 시험일만 적어요. 다음 해 일정이 공고되기 전에는 화면에 "○○○○년 일정 발표 전"이 나와요.

## 다시 만들기

```
npm run certifications:build            # 바뀔 내용만 보여 줌(넣지 않은 자격, 뺀 회차)
npm run certifications:build -- --write # src/data/certifications/certifications.json에 씀
npm test
```

PR에는 고친 출처 주소를 적고, 팀원 한 명이 원자료와 대조해요(CLAUDE.md "규칙 데이터 다루기").

## 자동으로 살피기

`.github/workflows/certifications-watch.yml`이 매주 월요일에 `scripts/certifications-watch.mts`를 돌려요.

1. 소개 페이지마다 자격증 부분만 잘라 지문을 만들고 `pages.json`의 `sectionHash`와 비교해요.
2. 데이터에 앞으로 접수할 회차가 하나도 없는 시험 자격증을 모아요(새 일정 공고를 확인할 차례).
3. 둘 중 하나라도 있으면 `certifications-watch` 이슈를 열거나, 열린 이슈에 댓글을 달아요. 바뀐 페이지는 새 원문을 보여 줘요.

데이터는 자동으로 바꾸지 않아요. 새 표기가 어느 자격증인지는 사람이 판단해야 하고, 규칙 데이터는 원자료 대조를 거쳐야 하기 때문이에요. 이슈를 보고 `pages.json`·`aliases.json`·`meta.json`을 고친 뒤 다시 만들어 PR을 올려요. 페이지 표기를 고쳤으면 지문도 다시 적어요.

```
node --experimental-strip-types scripts/certifications-watch.mts --init   # 지금 페이지의 지문을 pages.json에 적음
```

## 저장소의 교육과정 단위와 잇기

소개 페이지 이름과 저장소 단위 id의 대응은 `scripts/certifications-build.mts`의 `UNIT_LINKS`에 있어요. `units/`에 새 트랙을 더하면 여기에도 한 줄을 더해야 그 트랙 학생에게 자격증이 보여요. 빠뜨리면 `tests/career-links.test.ts`가 알려 줘요(소개 페이지가 없는 예술학부 다섯 전공만 예외).

## 신청 사이트 주소(applyUrlKind)

`applyUrl`은 시행기관의 원서접수(`apply`) 또는 시험일정(`schedule`) 페이지다. 2026-11-26에 기관 첫 화면으로 적혀 있던 42곳을 직접 열어 확인한 페이지로 바꿨다. 찾지 못한 곳(외식경영관리사, CMC, Siemens, 기록물관리 전문요원, 다문화사회 전문가, 서비스·경험디자인기사)은 첫 화면 그대로 두고 `applyUrlKind: "home"`을 붙여, 화면 링크 이름이 "신청하기" 대신 "기관 홈페이지"로 보인다. 금융투자협회·한국금융연수원·삼일회계법인·정책분석평가사 일정 페이지는 표를 브라우저에서 불러오는 구조라 받아 온 본문에는 날짜가 없었다(브라우저로 한 번 열어 확인할 것). `scripts/certifications/meta.json`의 `applyUrlKind`를 고치고 `npm run certifications:build -- --write`.

자격증마다 보이는 비교과 포인트는 `src/lib/certifications/points.ts`가 교외 비교과 배점표(`src/data/extracurricular/outside-points.json`)로 셈한다(`docs/extracurricular-import.md`).
