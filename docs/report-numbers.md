# 보고서용 숫자 한 장

`node --experimental-strip-types scripts/report-numbers.mts`가 세어 만든 표다. 손으로 고치지 않는다. 여기에 없는 숫자(사용자 수, 만족도, 정확도)는 잰 적이 없으니 보고서에 적지 않는다.

| 무엇 | 값 | 세는 방법 | 센 날 |
|---|---|---|---|
| 트랙 | 49개 | `src/data/curriculum/units/*.json`의 `kind: track` | 2026-12-24 |
| 학과 · 전공 | 22개 | 같은 폴더의 `kind: department` | 2026-12-24 |
| 마이크로디그리 | 29개 | 같은 폴더의 `kind: md` | 2026-12-24 |
| 과목 | 2,155개 | `src/data/curriculum/catalog.json`의 `courses` | 2026-12-24 |
| 비교과 프로그램 | 336개 | `src/data/extracurricular/programs.json`의 `programs` | 2026-12-24 |
| 자격증 | 174개 | `src/data/certifications/certifications.json`의 `certifications` | 2026-12-24 |
| 체험 학생(가상) | 8명 | `src/data/scenarios/*.json` | 2026-12-24 |
| 계산 · 데이터 · 화면 값 시험 | 2,434개 통과 · 실패 0(파일 127개) | `npm run test:count` | 2026-12-24 |
| 끝-끝 시험(PC · 휴대폰 합) | 520개(파일 34개) | `npx playwright test --list`(목록 수, 통과 수는 PR의 GitHub Actions) | 2026-12-24 |
| 화면 점검 PC 1440 | 190번 열어 문제 0 · 죽은 링크 0 | `npm run judging` | 2026-12-24 |
| 화면 점검 휴대폰 375 | 190번 열어 문제 0 · 죽은 링크 0 | `npm run judging` | 2026-12-24 |
| 예상 졸업 시기가 세 화면에서 같은가 | 16 / 16(학생 × 크기) | `npm run judging`(홈 · 이수 현황 · 졸업 내비) | 2026-12-24 |

- 과목은 폐지되거나 이름이 바뀐 옛 과목도 넣은 사전의 수다. 지금 열리는 과목 수가 아니다.
- 학과 · 전공 가운데 졸업요건 확인이 필요한 곳은 화면에 그렇게 적혀 있다.
