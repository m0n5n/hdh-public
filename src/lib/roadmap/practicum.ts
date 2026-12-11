// 국내 현장실습 학점(src/data/rules/practicum.json, 2026-1학기 학업이수가이드 산학협력과정)을 로드맵에 넣고 센다.
// 로드맵에서는 과목을 정하지 않은 학점 칸(kind: 'credits')에 practicum(과정 id)을 붙여 넣는다. 그 학기 수강 한도 안에서 센다
// (산학협력교육프로그램 이수 학기에는 수강신청 가능학점 안에서 인정 학점을 빼고 다른 과목을 들을 수 있다, 학업이수가이드 PDF 51쪽).
// 해외현장실습은 해외 프로그램(overseas-practicum)으로 넣고, 졸업장 미리보기에서 둘을 합쳐 "산학협력" 학점으로 센다.
import { z } from 'zod';
import practicumJson from '../../data/rules/practicum.json';
import { selectBundle, type Curriculum } from '../curriculum/load';
import type { Area, Student } from '../curriculum/schema';
import { hasPassed, passedCodes } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import { withCombination } from './check';
import { layoutOverseas, overseasData, type OverseasData } from './overseas-data';
import { earliestTermFor, withCourse } from './place';
import type { PlanItem, Roadmap } from './schema';

export const PracticumRulesSchema = z.object({
  checkedAt: z.string(),
  programs: z.array(z.object({ id: z.string(), name: z.string(), credits: z.number().int().min(1), majorMax: z.number().int(), minCompletedTerms: z.number().int().nullable() })).min(1),
  perProgramMax: z.number().int(),
  majorMax: z.number().int(),
  total: z.number().int(),
  source: z.string(),
});
export type PracticumRules = z.infer<typeof PracticumRulesSchema>;
let cached: PracticumRules | null = null;
export const practicumRules = (): PracticumRules => (cached ??= PracticumRulesSchema.parse(practicumJson));

export type PracticumItem = Extract<PlanItem, { kind: 'credits' }> & { practicum: string };

/** 현장실습 학점 칸. 처음에는 일반선택(free)으로 넣는다(전공 인정은 참가 전 승인이 있어야 한다) */
export function newPracticumItem(id: string, rules: PracticumRules = practicumRules()): PracticumItem {
  const p = rules.programs.find((x) => x.id === id);
  if (!p) throw new Error(`현장실습 과정이 없다: ${id}`);
  return { kind: 'credits', area: 'free', credits: p.credits, label: p.name, practicum: p.id };
}

export const isPracticumItem = (i: PlanItem): i is PracticumItem => i.kind === 'credits' && !!i.practicum;

/** 앞으로의 학기에 넣은 현장실습 학점: 국내(학점 칸) + 해외현장실습(해외 프로그램의 practicum 묶음) */
export function plannedPracticumCredits(roadmap: Roadmap, completedTerms: number, data: OverseasData = overseasData()): { domestic: number; overseas: number; total: number } {
  const domestic = roadmap.terms.filter((t) => t.term > completedTerms).reduce((a, t) => a + t.items.filter(isPracticumItem).reduce((b, i) => b + i.credits, 0), 0);
  const overseas = layoutOverseas(roadmap, completedTerms, data)
    .filter((p) => p.program?.plan?.caps.includes('practicum'))
    .reduce((a, p) => a + p.terms.reduce((b, t) => b + t.total, 0), 0);
  return { domestic, overseas, total: domestic + overseas };
}

const termCredits = (cur: Curriculum, passed: ReadonlySet<string>, items: PlanItem[]) =>
  items.reduce((a, i) => a + (i.kind === 'credits' ? i.credits : i.kind === 'course' && i.status !== 'dropped' && !hasPassed(cur, passed, i.code) ? (cur.catalog.get(i.code)?.credits ?? 0) : 0), 0);

/**
 * 비교용 사본: 현장실습 과정 하나를 넣은 로드맵(원본은 바꾸지 않는다).
 * 넣을 학기는 지금 학기 다음부터 졸업 학기 앞까지(자격 학기 이상) 가운데 계획한 학점이 가장 적은 학기. 그 학기가 수강 한도를 넘으면 뒤에 넣은 과목부터 들을 수 있는 학기로 옮긴다.
 */
export function withPracticumTerm(student: Student, roadmap: Roadmap, cur: Curriculum, id = 'domestic-4m', rules: PracticumRules = practicumRules()): { roadmap: Roadmap; term: number; moved: { code: string; from: number; to: number | null }[] } | null {
  const p = rules.programs.find((x) => x.id === id);
  if (!p) return null;
  const s = withCombination(student, roadmap);
  const passed = passedCodes(cur, s);
  const cap = selectBundle(cur, s).common.termCreditCap;
  const abroad = new Set(layoutOverseas(roadmap, s.completedTerms).flatMap((x) => x.terms.filter((t) => t.abroad).map((t) => t.term)));
  const firstOk = Math.max(s.completedTerms + 2, (p.minCompletedTerms ?? 0) + 1);
  const last = Math.max(NORMAL_TERMS, ...roadmap.terms.map((t) => t.term));
  const candidates = Array.from({ length: Math.max(0, last - firstOk + 1) }, (_, i) => firstOk + i).filter((t) => !abroad.has(t));
  if (candidates.length === 0) return null;
  const load = (t: number) => termCredits(cur, passed, roadmap.terms.find((x) => x.term === t)?.items ?? []);
  const term = [...candidates].sort((a, b) => load(a) - load(b) || a - b)[0];
  const item = newPracticumItem(id, rules);
  let r: Roadmap = roadmap.terms.some((t) => t.term === term)
    ? { ...roadmap, terms: roadmap.terms.map((t) => (t.term === term ? { ...t, items: [...t.items, item] } : t)) }
    : { ...roadmap, terms: [...roadmap.terms, { term, items: [item] }].sort((a, b) => a.term - b.term) };
  const moved: { code: string; from: number; to: number | null }[] = [];
  // 한도를 넘으면 뒤에 넣은 과목부터 옮긴다
  for (;;) {
    const items = r.terms.find((t) => t.term === term)?.items ?? [];
    if (termCredits(cur, passed, items) <= cap) break;
    const course = [...items].reverse().find((i): i is Extract<PlanItem, { kind: 'course' }> => i.kind === 'course' && i.status !== 'dropped' && !hasPassed(cur, passed, i.code));
    if (!course) break;
    r = { ...r, terms: r.terms.map((t) => (t.term === term ? { ...t, items: t.items.filter((i) => i !== course) } : t)) };
    const place = earliestTermFor(student, r, course.code, cur);
    const to = place.ok && place.term !== term ? place.term : null;
    if (to !== null) r = withCourse(r, to, course.code, course.area as Area);
    moved.push({ code: course.code, from: term, to });
  }
  return { roadmap: r, term, moved };
}
