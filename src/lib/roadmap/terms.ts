// 학기 순번을 다루는 작은 함수들.
// 학기 순번(1학년 1학기 = 1)은 실제로 다닌 학기만 센다. 휴학한 학기는 순번에 들어가지 않으므로
// 순번만으로는 그 학기가 1학기인지 2학기인지 알 수 없다. 그래서 달력 학기(예: 2026-2)를 따로 계산한다.
import type { Curriculum } from '../curriculum/load';
import type { RecentOffering, Student, UnitVersion } from '../curriculum/schema';
import { hasPassed } from '../engine/evaluate';

export interface CalendarTerm {
  year: number;
  semester: 1 | 2;
}

type TermStudent = Pick<Student, 'entrySemester'> & Partial<Pick<Student, 'completedTerms' | 'records' | 'upcomingTerm' | 'admissionYear' | 'plannedLeaves'>>;

const parse = (label: string): CalendarTerm => ({ year: Number(label.slice(0, 4)), semester: Number(label.slice(5)) as 1 | 2 });
export const shift = (t: CalendarTerm, n: number): CalendarTerm => {
  const index = t.year * 2 + (t.semester - 1) + n;
  return { year: Math.floor(index / 2), semester: ((index % 2) + 1) as 1 | 2 };
};

/** 성적 기록에 나온 학기들(오래된 순). 한 학기에 기록이 하나라도 있으면 그 학기를 다녔다고 본다(계절학기 기록은 빼고). */
function recordedTerms(student: TermStudent): CalendarTerm[] {
  return [...new Set((student.records ?? []).filter((r) => !r.season).map((r) => r.term))].sort().map(parse);
}

/**
 * 다음에 다닐 학기(completedTerms + 1번째)의 달력 학기.
 * upcomingTerm이 있으면 그 값(휴학 중인 학생의 복학 학기), 없으면 마지막 기록 학기의 다음 학기.
 * 기록도 없으면 null.
 */
export function upcomingCalendar(student: TermStudent): CalendarTerm | null {
  if (student.upcomingTerm) return parse(student.upcomingTerm);
  const recorded = recordedTerms(student);
  return recorded.length > 0 ? shift(recorded[recorded.length - 1], 1) : null;
}

/**
 * 학기 순번의 달력 학기.
 * 지난 학기는 성적 기록에서, 앞으로의 학기는 다음 학기부터 쉬지 않고 다닌다고 보고 센다.
 * 기록이 없으면 입학 연도와 entrySemester(엇학기 입학이면 2)로 센다.
 */
export function calendarOf(student: TermStudent, term: number): CalendarTerm {
  const completed = student.completedTerms ?? 0;
  const recorded = recordedTerms(student);
  if (term <= completed && recorded.length === completed && term >= 1) return recorded[term - 1];
  // 앞으로 쉴 학기(plannedLeaves): afterTerm번째 학기 뒤의 학기는 쉰 학기 수만큼 달력이 밀린다
  const skipped = (student.plannedLeaves ?? []).filter((l) => l.afterTerm < term && term > completed).reduce((a, l) => a + l.terms, 0);
  const next = upcomingCalendar(student);
  if (next && completed > 0) return shift(next, term - (completed + 1) + skipped);
  const start: CalendarTerm = { year: student.admissionYear ?? 0, semester: student.entrySemester };
  return shift(start, term - 1 + skipped);
}

/** 달력 학기 이름(예: "2027-1") */
export const calendarLabel = (t: CalendarTerm): string => `${t.year}-${t.semester}`;
export const parseCalendar = parse;
/** 달력 학기 a에서 b까지 몇 학기인지(b가 뒤면 양수) */
export const semestersBetween = (a: CalendarTerm, b: CalendarTerm): number => b.year * 2 + b.semester - (a.year * 2 + a.semester);

/** 학기 순번이 1학기인지 2학기인지. 휴학으로 순번과 달력이 어긋나도 맞게 센다. */
export function semesterOf(student: TermStudent, term: number): 1 | 2 {
  return calendarOf(student, term).semester;
}

/** 지금 다니는(또는 곧 시작할) 학기 순번 */
export const currentTerm = (student: Pick<Student, 'completedTerms'>): number => student.completedTerms + 1;

/** 그 학기에 과목이 열리는지. 지금 열리지 않는 옛 과목은 어느 학기에도 열리지 않는다 */
export function isOffered(cur: Curriculum, code: string, semester: 1 | 2): boolean {
  const course = cur.catalog.get(code);
  // 지금 열리지 않는 옛 과목(retired)은 새로 계획할 수 없다.
  return !!course && !course.retired && course.offered.includes(semester);
}

/**
 * 선수과목의 종류. official: 학교 과목표의 선수과목(source 없음, 점검이 막는다).
 * recommended: 다른 자료에서 옮긴 권장 선수과목(source 있음, 예: 수업계획서). all: 둘 다.
 */
export type PrerequisiteKind = 'official' | 'recommended' | 'all';
const kindMatches = (p: { source?: string }, kind: PrerequisiteKind) => kind === 'all' || (kind === 'recommended') === !!p.source;

/** 먼저 들어야 하는 과목 가운데 아직 채우지 못한 것. earlier는 앞 학기에 계획한 과목. 기본은 학교 과목표의 선수과목만 본다 */
export function unmetPrerequisites(cur: Curriculum, versions: UnitVersion[], code: string, passed: ReadonlySet<string>, earlier: ReadonlySet<string>, kind: PrerequisiteKind = 'official'): string[] {
  const requires = new Set(versions.flatMap((v) => v.prerequisites.filter((p) => p.course === code && kindMatches(p, kind)).flatMap((p) => p.requires)));
  return [...requires].filter((r) => !hasPassed(cur, passed, r) && !earlier.has(r));
}

/**
 * 수업계획서 선수과목 칸의 글에 이름이 그대로 적힌 과목 가운데 계획에 함께 있는 것(D-058).
 * "컴퓨터프로그래밍 또는 C 언어"처럼 여럿 가운데 하나라 선수과목 규칙으로 옮기지 못한 글도, 둘 다 들을 계획이면 앞에 두는 것이 맞다. 되도록 앞에 두는 데만 쓴다.
 */
export function namedInSyllabus(cur: Curriculum, code: string, inPlan: readonly string[]): string[] {
  const text = courseNameKey(cur.catalog.get(code)?.syllabusPrerequisite?.text ?? '');
  if (!text) return [];
  return inPlan.filter((c) => {
    const name = courseNameKey(cur.catalog.get(c)?.name ?? '');
    return c !== code && name.length >= NAMED_MIN && text.includes(name);
  });
}
/** 이보다 짧은 이름은 다른 낱말 속에 우연히 들어 있을 수 있어 보지 않는다 */
const NAMED_MIN = 4;

/** 권장 선수과목(수업계획서 등)의 출처. 그 과목에 권장 선수과목이 없으면 null */
export function recommendedPrerequisiteSource(versions: UnitVersion[], code: string): string | null {
  return versions.flatMap((v) => v.prerequisites).find((p) => p.course === code && p.source)?.source ?? null;
}

/** 최근 학교 시간표에 열리지 않은 과목이면 그 정보(catalog.json의 recentOffering). 열렸으면 null */
export function recentOfferingOf(cur: Curriculum, code: string): RecentOffering | null {
  return cur.catalog.get(code)?.recentOffering ?? null;
}

/** 과목 이름 비교용 열쇠(띄어쓰기 · 가운뎃점 무시). 코드가 달라도 이름이 같으면 같은 과목을 두 번 넣지 않는 데 쓴다 */
export const courseNameKey = (name: string): string => name.replace(/[\s·ㆍ・]/g, '').toLowerCase();

const PART = /(Ⅳ|Ⅲ|Ⅱ|Ⅰ|IV|III|II|I|[1-4])$/;
const PART_NO: Readonly<Record<string, number>> = { Ⅰ: 1, Ⅱ: 2, Ⅲ: 3, Ⅳ: 4, I: 1, II: 2, III: 3, IV: 4 };
/** 이어지는 과목(회로이론 Ⅰ · Ⅱ)의 이름과 번호. 번호로 끝나지 않으면 null */
export function coursePart(name: string): { base: string; no: number } | null {
  const text = name.trim();
  const hit = PART.exec(text);
  if (!hit) return null;
  const base = courseNameKey(text.slice(0, hit.index));
  return base.length < 2 ? null : { base, no: PART_NO[hit[1]] ?? Number(hit[1]) };
}
/** b가 a의 앞 편인지(회로이론 Ⅰ은 회로이론 Ⅱ의 앞 편) */
export function isEarlierPart(a: string, b: string): boolean {
  const x = coursePart(a);
  const y = coursePart(b);
  return !!x && !!y && x.base === y.base && y.no < x.no;
}
