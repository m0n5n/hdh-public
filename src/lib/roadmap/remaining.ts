// 내 전공(트랙 · 학과 · 부전공)에서 아직 듣지 않은 과목 전부(AO-4): 이수구분마다 남은 학점과 과목, 이미 계획했으면 그 학기.
// 새 판정을 만들지 않는다: 학점은 evaluate(지금)와 checkRoadmap(로드맵대로)의 값, 과목은 학번에 맞는 과목표 그대로다.
import { selectBundle, type Curriculum } from '../curriculum/load';
import { CATEGORIES, type Area, type Category, type Student } from '../curriculum/schema';
import { evaluate, hasPassed, passedCodes, type SlotReport } from '../engine/evaluate';
import { withCombination, type RoadmapCheck } from './check';
import { inProgressOf, withInProgress } from './inprogress';
import { capCredits, fillSlot, movePlan } from './move';
import { plannedTerms, withCourse } from './place';
import type { PlanItem, Roadmap } from './schema';
import { recentOfferingOf } from './terms';

export interface RemainingCourse {
  code: string;
  credits: number;
  category: Category;
  offered: readonly number[];
  /** 최근 학교 시간표에 열리지 않은 과목 */
  closed: boolean;
  /** 로드맵에 있으면 그 학기 */
  plannedTerm: number | null;
}
export interface RemainingGroup {
  category: Category;
  /** 마친 것과 이번 학기에 듣는 것으로 셀 때 모자란 학점 */
  left: number;
  /** 로드맵대로 다 들어도 모자란 학점 */
  short: number;
  courses: RemainingCourse[];
}
export interface RemainingUnit {
  area: Area;
  unitId: string;
  unitName: string;
  /** 이수구분마다 아직 듣지 않은 학점(과목이 남지 않은 이수구분도). 로드맵에 넣은 것도 듣기 전이면 남은 것이다 */
  left: Record<Category, number>;
  groups: RemainingGroup[];
}

type By = SlotReport['byCategory'];
/** 이수구분의 모자란 학점. 전공기초 · 전공필수를 넘겨 들은 학점은 전공선택으로 센다(gaps.ts와 같다) */
export const shortOf = (by: By | undefined, c: Category): number => {
  if (!by) return 0;
  const over = (x: Category) => Math.max(0, by[x].earned - by[x].required);
  return Math.max(0, by[c].required - by[c].earned - (c === '전공선택' ? over('전공기초') + over('전공필수') : 0));
};

export function remainingMajors(student: Student, roadmap: Roadmap, cur: Curriculum, check: RoadmapCheck): RemainingUnit[] {
  if (check.combinationError) return [];
  // 이번 학기에 듣고 있는 과목은 앞으로 들을 과목이 아니다: 마친 것으로 보고 센다
  const s = withInProgress(withCombination(student, roadmap), inProgressOf(student, roadmap), cur);
  const bundle = selectBundle(cur, s);
  const now = evaluate(cur, bundle, s);
  const after = check.projected?.report ?? now;
  const passed = passedCodes(cur, s);
  const planned = plannedTerms(s, roadmap);
  const units = [
    ...bundle.slots.map((x) => ({ area: x.role as Area, unit: x.unit, version: x.version, now: now.slots.find((r) => r.unitId === x.unit.id)?.byCategory, after: after.slots.find((r) => r.unitId === x.unit.id)?.byCategory })),
    ...bundle.additions.filter((a) => a.type === 'minor').map((x) => ({ area: 'minor' as Area, unit: x.unit, version: x.version, now: now.additions.find((r) => r.unitId === x.unit.id)?.byCategory, after: after.additions.find((r) => r.unitId === x.unit.id)?.byCategory })),
  ];
  return units.map((u) => ({
    area: u.area,
    unitId: u.unit.id,
    unitName: u.unit.name,
    left: { 전공기초: shortOf(u.now, '전공기초'), 전공필수: shortOf(u.now, '전공필수'), 전공선택: shortOf(u.now, '전공선택') },
    groups: CATEGORIES.map((category): RemainingGroup => ({
      category,
      left: shortOf(u.now, category),
      short: shortOf(u.after, category),
      courses: u.version.courses.flatMap((c): RemainingCourse[] => {
        const course = cur.catalog.get(c.code);
        if (!course || c.category !== category || hasPassed(cur, passed, c.code)) return [];
        return [{ code: c.code, credits: course.credits, category, offered: course.offered, closed: recentOfferingOf(cur, c.code) !== null, plannedTerm: planned.get(c.code) ?? null }];
      }),
    })).filter((g) => g.courses.length > 0),
  }));
}

type Target = { code: string; area: Area; category: Category };
const fits = (i: PlanItem, x: Target) => i.kind === 'credits' && !i.practicum && i.area === x.area && (!i.category || i.category === x.category);

/** 이 과목을 놓을 수 있는 학기들(이른 순). 과목을 안 고른 같은 자리 칸이 있는 학기에서는 그 칸을 쓴다. 규칙은 과목 옮기기(movePlan)와 같다 */
export function remainingTerms(input: { student: Student; roadmap: Roadmap; cur: Curriculum; check: RoadmapCheck }, x: Target): { term: number; slot: boolean }[] {
  const { roadmap, cur } = input;
  const credits = cur.catalog.get(x.code)?.credits ?? 0;
  const item: PlanItem = { kind: 'course', code: x.code, area: x.area, status: 'planned' };
  const okIn = (r: Roadmap, check: RoadmapCheck) => movePlan({ ...input, check, roadmap: { ...r, terms: [{ term: 0, items: [item] }, ...r.terms] } }, 0, 0).options.flatMap((o) => (o.state === 'ok' ? [o.term] : []));
  const slotCredits = new Map(roadmap.terms.map((t) => [t.term, t.items.reduce((n, i) => n + (fits(i, x) ? capCredits(i, cur) : 0), 0)]));
  const hasSlot = (term: number) => credits > 0 && (slotCredits.get(term) ?? 0) >= credits;
  // 안 고른 칸을 비워 보면 놓을 수 있는 학기
  const slots = roadmap.terms.some((t) => hasSlot(t.term))
    ? okIn(
        { ...roadmap, terms: roadmap.terms.map((t) => (hasSlot(t.term) ? { ...t, items: t.items.filter((i) => !fits(i, x)) } : t)) },
        { ...input.check, terms: input.check.terms.map((t) => (hasSlot(t.term) ? { ...t, credits: t.credits - slotCredits.get(t.term)! } : t)) },
      ).filter(hasSlot)
    : [];
  return [...slots.map((term) => ({ term, slot: true })), ...okIn(roadmap, input.check).filter((t) => !slots.includes(t)).map((term) => ({ term, slot: false }))].sort((a, b) => a.term - b.term);
}

/** 고른 학기에 넣은 새 로드맵. 안 고른 같은 자리 칸이 있으면 그 칸을 이 과목으로 바꾼다 */
export function placeRemaining(roadmap: Roadmap, x: Target, term: number, cur: Curriculum): Roadmap {
  const credits = cur.catalog.get(x.code)?.credits ?? 0;
  const items = roadmap.terms.find((t) => t.term === term)?.items ?? [];
  const slots = items.flatMap((i, index) => (fits(i, x) ? [{ index, credits: capCredits(i, cur) }] : []));
  if (slots.reduce((n, i) => n + i.credits, 0) < credits || credits === 0) return withCourse(roadmap, term, x.code, x.area);
  return fillSlot(roadmap, term, (slots.find((i) => i.credits >= credits) ?? slots[0]).index, x.code, cur);
}
