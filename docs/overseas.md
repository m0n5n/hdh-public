# 해외 프로그램 데이터와 계산

교환학생·방문학생·1+1·학기어학연수·방학 단기연수·디즈니 프로그램·KOICA 해외봉사·해외현장실습·HANSUNG 해외인턴십을 로드맵에 넣으면, 졸업에 주는 영향을 학교 규정으로 다시 계산한다. 가정은 `docs/decisions.md` 28, 손 계산 시나리오는 `docs/scenarios.md` "해외 프로그램".

## 1. 데이터

| 파일 | 원자료 | 만드는 법 |
|---|---|---|
| `src/data/overseas/programs.json` | `data-sources/school/교환학생/해외프로그램_목록.csv`(20개) | `scripts/overseas/import.mts` |
| `src/data/overseas/partners.json` | `data-sources/school/교환학생/교류대학_목록.csv`(35개교) | 같은 도구 |
| `src/data/curriculum/common.json`의 `overseasCredits` | 교환학생제·학점상호교류 시행세칙, 2026-1학기 학업이수가이드 25~26·45~47쪽 | 손으로(출처를 `source`에) |

```
node --experimental-strip-types scripts/overseas/import.mts           # 미리보기
node --experimental-strip-types scripts/overseas/import.mts --write   # 파일에 씀
npm test
```

- `programs.json`의 `csv` 칸은 학교 CSV 한 줄을 글자 그대로 옮긴다. 화면의 기간·비용·인정 학점·선발 시기는 이 칸을 그대로 보인다.
- 계산에 쓰는 값(자격, 학점 칸, 방학/학기, 합산 상한 묶음)은 도구의 `RULES`에 프로그램 이름별로 적었다. 숫자는 CSV와 정리 문서(`교환학생_규정_정리.md`, `해외프로그램_정리.md`)에 있는 것만 쓰고, 자료에 없는 것은 `unverified`에 적는다(화면 "확인 필요"). CSV의 "확인필요" 칸은 `unverified`의 첫 줄로 그대로 들어간다.
- 자료끼리 다른 값(디즈니 인정 학점)은 `plan.bases`에 둘 다 두고 학생이 고른다.
- CSV에 프로그램이 늘면 `RULES`에 같은 이름으로 한 줄을 더한다(없으면 도구가 멈춘다). 학점 인정이 자료에 없으면 `plan: null`.
- `tests/overseas.test.ts`가 CSV를 다시 바꿔 JSON과 같은지, `csv` 칸이 원자료와 같은지 확인한다.

## 2. 로드맵 항목

`src/lib/roadmap/schema.ts`의 `kind: 'overseas'`. 넣은 학기에 떠나고(방학 프로그램은 다녀오는 방학의 앞 학기), `terms`에 학기마다 인정받을 학점 나누기(영역별 학점)를 둔다. 처음 값은 `newOverseasItem`이 규칙의 기본값으로 만든다.

## 3. 계산

| 무엇 | 어디서 |
|---|---|
| 해외 학점을 영역별로 더하고, 해외에서 보내는 학기의 본교 과목·학점 칸은 빼고(`abroad-course`, `abroad-credits`), 그 학기 비교과는 0점(`abroad-activity`) | `checkRoadmap`(`lib/roadmap/check.ts`) |
| 해외 학기와 학기별 학점 펼치기, P/N 학점 | `layoutOverseas`(`lib/roadmap/overseas-data.ts`) |
| 프로그램 없이 계산한 결과와 비교, 해외 학기의 과목을 다른 학기로 옮겨 다시 계산, 자격·학점 상한 경고, 글로벌리더 | `checkOverseas`(`lib/roadmap/overseas.ts`) |
| 나에게 맞는 해외 프로그램(지원 가능 여부, 가장 이른 학기) | `compareOverseas`(같은 파일) |
| 문장, 지원 시기(공지 데이터의 최근 공지를 날짜순), 귀국 후 성적인정 8단계 | `features/overseas/viewModel.ts` |

화면: 로드맵 편집 화면의 "더하기 → 해외"와 아래의 "해외 프로그램이 졸업에 주는 영향", 진로 로드맵 추가 기능의 "해외 프로그램 비교"(`/overseas`).
