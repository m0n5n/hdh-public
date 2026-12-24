// 2026년 시간표의 이수 학년(src/data/timetable/years.json, scripts/timetable/build.mts가 만든다).
// 학교가 이 학년에게 권하는 과목이라는 뜻이지 수강 제한이 아니다. 그래서 자동 배치 · 진단에서 권장 조건으로만 쓴다.
// 분반 · 학기마다 다르면 가장 낮은 학년이고, 전학년이거나 시간표에 없는 과목은 null(이 조건을 보지 않는다).
import yearsJson from '../../data/timetable/years.json';

const YEARS: Readonly<Record<string, number>> = yearsJson.years;

/** 과목의 이수 학년(1~4). 자료가 없으면 null */
export const courseYearOf = (code: string): number | null => (Object.hasOwn(YEARS, code) ? YEARS[code] : null);

/** 학기 순번의 학년(1~4). 추가 학기(9학기~)는 4학년으로 본다 */
export const gradeOfTerm = (term: number): number => Math.min(4, Math.ceil(term / 2));

/** 이만큼 이르면 "너무 이르다"고 본다(예: 4학년 과목을 2학년에) */
export const EARLY_YEARS = 2;

/** 이름으로 고학년 과목이라고 보는 말 */
const SENIOR_NAME = /캡스톤|종합설계/;

/**
 * 자동 배치가 이 과목을 넣는 가장 이른 학기 순번(AN-1). 자료가 없어 정한 배치 규칙이며 학교 규칙이 아니다(docs/decisions.md 64).
 * - 최근 시간표에 열리지 않은 과목(stale): 3학년부터. 열리는지 확인할 시간이 있게 앞 두 학년에는 넣지 않는다
 * - 캡스톤디자인 · 종합설계: 3학년부터. 이수 학년이 2학년이면(프리캡스톤) 2학년부터
 * - 이수 학년 자료가 없는 전공필수: 2학년부터
 */
export function earliestAutoTerm(course: { code: string; name: string }, category: string | null, stale: boolean): number {
  if (stale) return 5;
  const year = courseYearOf(course.code);
  if (SENIOR_NAME.test(course.name)) return year === null ? 5 : Math.min(3, year) * 2 - 1;
  if (year !== null) return 1;
  return category === '전공필수' ? 3 : 1;
}

/** 이수 학년보다 몇 학년 이른 학기인지(이르지 않거나 자료가 없으면 0) */
export function yearsEarly(code: string, term: number): number {
  const year = courseYearOf(code);
  return year === null ? 0 : Math.max(0, year - gradeOfTerm(term));
}
