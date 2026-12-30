// 운영 대시보드의 졸업 시기 · 진로 분야 · 트랙 조합(D-059). 과목별 계획 인원(./index.ts)과 같은 로드맵 묶음을 받아 센다.
// 학생 수는 5명 미만이면 "5명 미만"(safeCount)으로만 내보내고, 5명 미만인 분야와 조합은 이름도 내보내지 않는다.
// 과목 · 비교과 · 자격증 수는 학생 화면의 목표 준비(lib/career careerPackage)와 같은 함수로 찾은 학교 자료다.
import { careerPackage, bookGoalId, bookGoalName, jobById, type PackageData } from '../career';
import { hasWord, topicsIn, topicWeight } from '../career/topics';
import { NORMAL_TERMS } from '../engine/graduation';
import { seasonalRules } from '../calendar/seasonal';
import { checkRoadmap, seasonalWishes, withCombination } from '../roadmap';
import { MIN_GROUP, safeCount, type DemandPlan, type SafeCount } from './index';

export interface FieldRow {
  /** 진로 이름에서 찾은 낱말(예: 보안) */
  word: string;
  students: number;
  courses: number;
  programs: number;
  certs: number;
}
export interface ComboRow {
  /** 전공 id 둘(이름 순서) */
  units: [string, string];
  students: number;
  /** 트랙가이드북이 추천한 조합 */
  inBook: boolean;
}
export interface SeasonalRow {
  code: string;
  /** 이 학기에만 열린다 */
  semester: 1 | 2;
  /** 아직 듣지 않은 학생 */
  students: number;
  /** 다음에 열릴 때 못 들으면 졸업이 밀리는 학생 */
  urgent: SafeCount;
}

export interface Overview {
  count: number;
  /** 지금 계획이면 언제 졸업하는지 */
  outlook: { onTime: SafeCount; oneLate: SafeCount; moreLate: SafeCount };
  goals: {
    /** 목표를 정한 학생 */
    set: SafeCount;
    /** 목표와 이어지는 비교과가 하나도 없는 학생 */
    noProgram: SafeCount;
    fields: FieldRow[];
    hiddenFields: number;
  };
  combos: {
    /** 두 전공을 고른 학생 */
    pairs: SafeCount;
    /** 서로 다른 조합 수(제1 · 제2 순서는 보지 않는다) */
    kinds: number;
    /** 같은 조합이 5명 미만인 학생 */
    alone: SafeCount;
    /** 그런 조합 수 */
    aloneKinds: number;
    inBook: SafeCount;
    rows: ComboRow[];
  };
  /** 계절학기에 열 만한 과목(D-060): 한 학기에만 열리는 필수 과목을 아직 듣지 않은 학생 */
  seasonal: {
    /** 이런 과목이 남은 학생 */
    waiting: SafeCount;
    /** 전공과목 최소 개설 인원(학교 계절학기 폐강 기준) */
    minStudents: number;
    /** 최소 개설 인원을 채우는 과목 수 */
    enough: number;
    rows: SeasonalRow[];
    hidden: number;
  };
}

const pairKey = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

/** 진로 이름의 낱말 가운데 분야로 묶을 만한 것(분석 · 정보처럼 넓은 말은 뺀다) */
const fieldsOf = (career: string) => topicsIn(career).filter((t) => topicWeight(t.word) > 1);

export function buildOverview(plans: readonly DemandPlan[], data: PackageData): Overview {
  const { cur } = data;
  const late = [0, 0, 0];
  const fields = new Map<string, { students: number; courses: Set<string>; programs: Set<string>; certs: Set<string> }>();
  const combos = new Map<string, { units: [string, string]; students: number }>();
  let set = 0;
  let noProgram = 0;
  const wishes = new Map<string, { code: string; semester: 1 | 2; students: number; urgent: number }>();
  let waiting = 0;
  for (const { student, roadmap } of plans) {
    late[Math.min(2, Math.max(0, checkRoadmap(student, roadmap, cur).graduationTerm - NORMAL_TERMS))] += 1;
    const wish = seasonalWishes(withCombination(student, roadmap), roadmap, cur);
    if (wish.length > 0) waiting += 1;
    for (const w of wish) {
      const r = wishes.get(w.code) ?? { code: w.code, semester: w.semester, students: 0, urgent: 0 };
      wishes.set(w.code, { ...r, students: r.students + 1, urgent: r.urgent + Number(w.urgent) });
    }
    const { primary, secondary } = roadmap.slots;
    if (secondary) {
      const units = pairKey(primary, secondary);
      const c = combos.get(units.join('+')) ?? { units, students: 0 };
      c.students += 1;
      combos.set(units.join('+'), c);
    }
    const job = jobById(roadmap.goalJobId);
    if (!job) continue;
    set += 1;
    const pkg = careerPackage(job, student, roadmap, data);
    if (pkg.programs.length === 0) noProgram += 1;
    for (const t of fieldsOf(bookGoalName(job.id) ?? job.name)) {
      const f = fields.get(t.word) ?? { students: 0, courses: new Set(), programs: new Set(), certs: new Set() };
      const of = (name: string) => t.forms.some((w) => hasWord(name.toLowerCase(), w));
      f.students += 1;
      for (const c of pkg.courses) if (of(c.name)) f.courses.add(c.code);
      for (const p of pkg.programs) if (of(p.name)) f.programs.add(p.id);
      // 다른 전공 소개에서 찾은 자격증은 세지 않는다: 내 전공 자료가 비어 있는 분야가 보여야 한다
      for (const c of pkg.certs) if (!c.elsewhere && of(c.name)) f.certs.add(c.id);
      fields.set(t.word, f);
    }
  }
  const inBook = ([a, b]: [string, string]) => !!data.careers && [...(data.careers.recommends.get(a) ?? []), ...(data.careers.recommends.get(b) ?? [])].some((r) => (r.from === a && r.to === b) || (r.from === b && r.to === a));
  const list = [...combos.values()].sort((a, b) => b.students - a.students || a.units.join().localeCompare(b.units.join()));
  const shown = list.filter((c) => c.students >= MIN_GROUP);
  const few = list.filter((c) => c.students < MIN_GROUP);
  const minStudents = seasonalRules().minEnrollment.major;
  const wanted = [...wishes.values()].filter((w) => w.students >= MIN_GROUP).sort((a, b) => b.students - a.students || b.urgent - a.urgent || a.code.localeCompare(b.code));
  const sum = (xs: readonly { students: number }[]) => xs.reduce((n, x) => n + x.students, 0);
  const rows = [...fields.entries()].map(([word, f]): FieldRow => ({ word, students: f.students, courses: f.courses.size, programs: f.programs.size, certs: f.certs.size }));
  return {
    count: plans.length,
    outlook: { onTime: safeCount(late[0]), oneLate: safeCount(late[1]), moreLate: safeCount(late[2]) },
    goals: {
      set: safeCount(set),
      noProgram: safeCount(noProgram),
      fields: rows.filter((r) => r.students >= MIN_GROUP).sort((a, b) => b.students - a.students || a.word.localeCompare(b.word, 'ko')),
      hiddenFields: rows.filter((r) => r.students < MIN_GROUP).length,
    },
    combos: {
      pairs: safeCount(sum(list)),
      kinds: list.length,
      alone: safeCount(sum(few)),
      aloneKinds: few.length,
      inBook: safeCount(sum(list.filter((c) => inBook(c.units)))),
      rows: shown.map((c) => ({ units: c.units, students: c.students, inBook: inBook(c.units) })),
    },
    seasonal: {
      waiting: safeCount(waiting),
      minStudents,
      enough: wanted.filter((w) => w.students >= minStudents).length,
      rows: wanted.map((w) => ({ ...w, urgent: safeCount(w.urgent) })),
      hidden: wishes.size - wanted.length,
    },
  };
}

/** 가상 학생마다 자기 전공의 책자 진로 가운데 하나를 목표로 둔다(순번대로 돌아가며). 과목 계획은 바꾸지 않는다 */
export function withSampleGoals(plans: readonly DemandPlan[], careers: PackageData['careers']): DemandPlan[] {
  return plans.map(({ student, roadmap }, i) => {
    const jobs = [...new Set([roadmap.slots.primary, roadmap.slots.secondary].flatMap((id) => (id ? (careers?.byUnit.get(id)?.jobs ?? []) : [])))];
    return { student, roadmap: jobs.length > 0 ? { ...roadmap, goalJobId: bookGoalId(jobs[i % jobs.length]) } : roadmap };
  });
}
