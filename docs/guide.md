# 사용 가이드(재현 장면) 운영 문서

`/guide`의 가이드는 영상이 아니다. **실제 화면 부품을 체험 학생(#yoon) 값으로 그리고**, 그 위에서 가짜 커서가 움직이며 누를 곳을 보여 준다. 화면을 고치면 가이드도 같이 바뀌므로 다시 찍을 일이 없다. 결정 배경은 `docs/decisions.md` 37.

## 어디에 무엇이 있나

| 무엇 | 어디 |
|---|---|
| 기능 목록(이름·한 줄 설명·누구에게·들어가는 곳·시간·묶음·가이드 장) | `src/data/guide/features.json` |
| 장면(장 8개, 단계마다 자막 + 화면 + 동작) | `src/data/guide/scenes/<장>.json` |
| 장 순서 | `src/features/guide/scenes.ts` |
| 형식(zod) | `src/features/guide/schema.ts` |
| 재생기(상태·틀·화면) | `src/features/guide/player/` |
| 직접 해 보기·시연 투어(코치) | `src/features/guide/coach/` |
| 가이드 페이지 | `src/features/guide/components/GuidePage.tsx`, 값은 `src/features/guide/viewModel.ts` |
| 들어오는 길(ⓘ·빈 화면·도움·첫 화면·"어디부터 볼까요?") | `src/features/guide/entry.ts`, `components/GuideLink.tsx`, `components/WhereFirst.tsx` |
| 자막 밖의 문구 | `src/content/ko.ts`의 `manual`, `tour` |

기능 이름·한 줄 설명·"이럴 때 써요"·첫 화면 핵심 기능 문구·화면 ⓘ 한 줄은 모두 `features.json`에서 나온다. **기능 설명을 고칠 때는 이 파일 한 곳만 고친다.**

## 장면 하나의 모양

```json
{
  "id": "plan",
  "screen": "home",
  "continue": true,
  "caption": "홈 맨 위에서 졸업 시기와 남은 것을 바로 봐요.",
  "actions": [
    { "type": "highlight", "target": "home-plan" },
    { "type": "bubble", "target": "home-plan", "text": "내 졸업 계획" }
  ],
  "coach": { "target": "home-plan", "mode": "read" }
}
```

- `screen`: 화면 id(`src/features/demo/screens.ts`). 틀이 그릴 수 있는 화면은 `schema.ts`의 `STAGE_SCREENS`. 새 화면을 장면에 쓰려면 `player/Stage.tsx`의 표에 한 줄을 더한다
- `guest`: 로그인 전 화면이면 `true`(체험 학생 고르기, 성적표 넣기)
- `continue`: 앞 단계의 화면 상태를 이어 쓴다(질문 1 → 2 → 3처럼). 없으면 그 화면의 처음 상태에서 시작한다
- `caption`: 한 단계 한 문장, 40자 안팎, "~요."로 끝낸다. 숫자는 쓰지 않는다(화면에 실제 계산값이 나온다)
- `target`: 화면의 `data-guide="…"` 이름. 화면에는 이 속성만 더한다(동작을 바꾸지 않는다). 공통 부품은 `guide="…"` 속성으로 넘긴다(`Button`, `Row`, `Card`, `Section`)
- `coach`: "직접 해 보기"에서 밝힐 곳과 방식. 없으면 마지막 동작의 대상을 읽기만 한다. `click`이면 학생이 실제로 눌러야 다음으로 간다

### 동작 7가지

| type | 하는 일 |
|---|---|
| `move` | 커서를 대상으로 옮긴다 |
| `click` | 커서가 눌리고 물결이 번진다. `real: true`면 실제로 누른다 |
| `type` | 입력 칸에 `text`를 한 글자씩 넣는다 |
| `scroll` | 대상이 틀 위쪽에 오게 스크롤한다 |
| `highlight` | 대상만 밝고 나머지는 어둡게 |
| `result` | 대상 둘레가 한 번 반짝인다(바뀐 숫자·카드) |
| `bubble` | 대상 옆에 짧은 말풍선(`text` 30자 이하) |

`real: true`는 **화면 안에서 끝나는 누르기에만** 쓴다(체험 학생 고르기, 질문의 "다음"). 시트를 여는 버튼은 시트가 틀 밖에 뜨므로 실제로 누르지 않는다.

## 고치는 법

### 자막만 고친다
`src/data/guide/scenes/<장>.json`의 `caption`을 고친다. 시연 투어의 말풍선도 같은 문장을 쓴다.

### 화면이 바뀌어 가리킬 곳이 없어졌다
`npm run e2e`의 "장 8개를 처음부터 끝까지 자동 재생한다"가 `화면에 없는 대상`으로 실패한다. 새 화면의 맞는 자리에 `data-guide`를 붙이거나 장면의 `target`을 바꾼다.

### 장을 더한다
1. `src/data/guide/scenes/<새장>.json`을 만든다(단계 3~5개)
2. `src/features/guide/scenes.ts`에 import 한 줄과 순서를 더한다
3. `features.json`에서 그 장에 딸린 기능의 `chapter`를 새 장 id로 바꾼다(장마다 기능이 하나 이상 있어야 한다)
4. `tests/guide-features.test.ts`의 장 목록, `scripts/guide/record.mts`의 `ORDER`를 맞춘다

### 기능을 더한다
`src/features/hub/groups.ts`에 한 줄, `features.json`의 `features`에 같은 키로 한 줄. 둘이 어긋나면 `tests/guide-features.test.ts`가 실패한다.

## 확인

```
npm test             # 형식, 기능 목록 ↔ 메뉴, 단계 길이(4~7초), 재생기 상태
npm run e2e          # 8장 PC·휴대폰 자동 재생, 대상 누락, 키보드, 움직임 줄이기, 직접 해 보기, 들어오는 길
```

눈으로 볼 때: `/guide?c=<장>&auto=1`(포스터 없이 바로 재생), `&rate=5`(5배 빠르게, 시험용).

## 영상·그림으로 내보내기

발표 자료나 안내문에 넣을 때만 쓴다. 결과는 저장소에 올리지 않는다(`.gitignore`의 `/guide-output/`).

```
npm run build && npx next start -p 3100     # 다른 창
npm run guide:record                        # 장마다 1080p 영상(.webm) + 단계별 그림(.png), guide-output/
npm run guide:record -- --only change       # 한 장만
npm run guide:record -- --phone             # 휴대폰 390×844
```

`guide-output/README.md`에 장별 자막과 파일 목록이 함께 나온다. 영상에는 체험 학생 값만 들어 있다.

## 지키는 것

- 계산(`src/lib`)을 건드리지 않는다. 장면은 화면을 그리기만 한다
- 장면 안의 화면은 격리된 상태라 주소·브라우저 저장소를 읽거나 쓰지 않는다
- 움직임은 transform·opacity만, 200~400ms. 움직임 줄이기에서는 자동으로 넘기지 않고 단계마다 마지막 모습만 보여 준다
- 재생 화면은 `inert` + `aria-hidden`이고, 자막이 화면 낭독기에 읽힌다
- 실제 학생 정보, 다른 서비스의 그림·문장, 영상·GIF 파일을 저장소에 넣지 않는다
