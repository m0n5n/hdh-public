// 다음 학기 과목별 계획 인원(AL-4): 학생들의 로드맵을 모아 그 학기에 계획한 학생을 센다. 예측이 아니라 로드맵에 넣은 계획을 센 값이다.
// 순수 함수: 로드맵 묶음과 학기를 받는다. 학생이 5명 미만인 수는 값 대신 '5명 미만'(hidden)으로만 내보낸다(개인이 드러나지 않게).
// 정원 자료가 없어 "부족하다"고 판정하지 않는다. 분반 수와 분반당 계획 학생 수만 낸다.
import { matchInVersion, selectBundle, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { hasPassed, passedCodes } from '../engine/evaluate';
import { calendarOf, criticalPath, withCombination, type CalendarTerm, type Roadmap } from '../roadmap';

export const MIN_GROUP = 5;

export interface DemandPlan {
  student: Student;
  roadmap: Roadmap;
}

/** 센 수. 1~4명이면 value 없이 hidden만(5명 미만). derived: 5명 이상이지만 전체에서 빼면 다른 학부의 5명 미만이 드러나 가린 값 */
export type SafeCount = { value: number; hidden: false } | { value: null; hidden: true; derived?: true };
export const safeCount = (n: number, min = MIN_GROUP): SafeCount => (n > 0 && n < min ? { value: null, hidden: true } : { value: n, hidden: false });

export interface CourseDemand {
  code: string;
  /** 이 학기에 계획한 학생 수(늘 5명 이상) */
  planned: number;
  /** 그 가운데 이 과목이 자기 전공의 전공필수인 학생 */
  required: SafeCount;
  /** 그 가운데 이번에 못 들으면 졸업이 밀리는 학생(졸업 내비의 가장 늦은 학기가 이 학기 이하) */
  delayed: SafeCount;
  /** 시간표의 분반 수(시간표에 없으면 null) */
  sections: number | null;
  /** 분반당 계획 학생 수(소수 첫째 자리) */
  perSection: number | null;
}

export interface DemandResult {
  /** 센 로드맵 수 */
  plans: number;
  /** 그 학기에 과목을 하나라도 계획한 학생 수 */
  students: SafeCount;
  courses: CourseDemand[];
  /** 계획한 학생이 적어 줄로 내보내지 않은 과목 수 */
  hiddenCourses: number;
}

/** 한 학생이 그 학기에 계획한 과목(학생마다 과목당 한 번). 휴학으로 그 학기를 다니지 않거나 이미 이수한 과목은 뺀다(재수강은 센다) */
function plannedIn({ student, roadmap }: DemandPlan, at: CalendarTerm, cur: Curriculum): { term: number; codes: Set<string> } | null {
  const s = withCombination(student, roadmap);
  const passed = passedCodes(cur, s);
  const t = roadmap.terms.find((x) => {
    if (x.term <= s.completedTerms) return false;
    const c = calendarOf(s, x.term);
    return c.year === at.year && c.semester === at.semester;
  });
  if (!t) return null;
  const codes = new Set(t.items.flatMap((i) => (i.kind === 'course' && (i.status === 'planned' || i.status === 'enrolled') && (i.retake || !hasPassed(cur, passed, i.code)) ? [i.code] : [])));
  return { term: t.term, codes };
}

export function courseDemand(plans: readonly DemandPlan[], at: CalendarTerm, cur: Curriculum, sectionsOf: (code: string) => number | null): DemandResult {
  const rows = new Map<string, { planned: number; required: number; delayed: number }>();
  let students = 0;
  for (const plan of plans) {
    const mine = plannedIn(plan, at, cur);
    if (!mine || mine.codes.size === 0) continue;
    students += 1;
    const s = withCombination(plan.student, plan.roadmap);
    const bundle = selectBundle(cur, s);
    const versions = [...bundle.slots, ...bundle.additions].map((x) => x.version);
    const nodes = new Map(criticalPath(plan.student, plan.roadmap, cur).nodes.map((n) => [n.code, n]));
    for (const code of mine.codes) {
      const row = rows.get(code) ?? { planned: 0, required: 0, delayed: 0 };
      row.planned += 1;
      if (versions.some((v) => matchInVersion(cur, v, code)?.category === '전공필수')) row.required += 1;
      const node = nodes.get(code);
      if (node && (node.late || (node.latest !== null && node.latest <= mine.term))) row.delayed += 1;
      rows.set(code, row);
    }
  }
  const courses = [...rows.entries()]
    .filter(([, r]) => r.planned >= MIN_GROUP)
    .map(([code, r]): CourseDemand => {
      const sections = sectionsOf(code);
      return { code, planned: r.planned, required: safeCount(r.required), delayed: safeCount(r.delayed), sections, perSection: sections ? Math.round((r.planned / sections) * 10) / 10 : null };
    })
    .sort((a, b) => b.planned - a.planned || a.code.localeCompare(b.code));
  return { plans: plans.length, students: safeCount(students), courses, hiddenCourses: rows.size - courses.length };
}

/** 전체 - (보이는 학부의 합)이 1~4명이면 뺄셈으로 드러난다 */
const leaks = (total: number, shown: readonly number[], min: number) => {
  const rest = total - shown.reduce((a, n) => a + n, 0);
  return rest > 0 && rest < min;
};

/**
 * 전체와 학부별 표를 함께 보일 때: 전체에서 보이는 학부를 빼면 남는 학부의 5명 미만이 드러난다.
 * 그때는 보이는 학부 가운데 가장 작은 값도 가려 남는 수를 5명 이상으로 만든다. groups는 전체를 겹치지 않게 나눈 것이어야 한다.
 */
export function guardGroups(total: DemandResult, groups: readonly DemandResult[], min = MIN_GROUP): DemandResult[] {
  const out = groups.map((g) => ({ ...g, courses: g.courses.map((c) => ({ ...c })) }));
  for (const t of total.courses) {
    const rows = () => out.flatMap((g) => g.courses.filter((c) => c.code === t.code).map((c) => ({ g, c })));
    if (leaks(t.planned, rows().map((r) => r.c.planned), min)) {
      const least = rows().sort((a, b) => a.c.planned - b.c.planned)[0];
      if (least) {
        least.g.courses = least.g.courses.filter((c) => c !== least.c);
        least.g.hiddenCourses += 1;
      }
    }
    for (const key of ['required', 'delayed'] as const) {
      const all = t[key];
      if (all.hidden) continue;
      const shown = rows().filter((r) => !r.c[key].hidden && r.c[key].value! > 0);
      if (!leaks(all.value, shown.map((r) => r.c[key].value!), min)) continue;
      const least = shown.sort((a, b) => a.c[key].value! - b.c[key].value!)[0];
      if (least) least.c[key] = { value: null, hidden: true, derived: true };
    }
  }
  return out;
}
