// 짜는 중인 로드맵에 아직 없는 것(AO-1): 학생이 놓은 과목은 그 학기에 그대로 두고, 졸업까지 남은 과목을 학기마다 추천한다.
// 빈 로드맵에서 하나씩 끌어 놓는 "넣을 과목"과 "자동으로 채우기"가 같은 결과를 쓴다. 계산은 자동 배치(auto-plan)가 한다.
import { gradeOfTerm } from '../curriculum/course-year';
import type { Curriculum } from '../curriculum/load';
import type { Category, Student } from '../curriculum/schema';
import { pickPlan } from '../roadmap/auto-plan';
import { SENIOR_LIGHTER } from '../roadmap/balance';
import { capCredits } from '../roadmap/move';
import type { PlanItem, PlanTerm, Roadmap } from '../roadmap/schema';
import { autoBases, autoPlanFor, type AutoLabels } from './auto';

export interface RestItem {
  /** 추천 학기 순번 */
  term: number;
  item: Extract<PlanItem, { kind: 'course' | 'credits' }>;
  category: Category | null;
  credits: number;
}

/** 이만큼 놓은 학기는 다 짠 것으로 본다(한 학기 5과목) */
const FULL_TERM = 15;
/** 4학년은 자동 배치가 두 과목 가볍게 두므로 그만큼 적어도 다 짠 학기다(D-079) */
const fullAt = (term: number) => (gradeOfTerm(term) >= 4 ? FULL_TERM - SENIOR_LIGHTER : FULL_TERM);

/** 직접 입력한 학점(K-MOOC 등)이 채우는 자리 */
const customArea = (i: Extract<PlanItem, { kind: 'custom' }>): 'liberal' | 'free' | null => (i.recognition === 'liberal' ? 'liberal' : i.recognition === 'free' ? 'free' : null);

/**
 * 로드맵에 더 넣으면 졸업하는 과목과 학점 칸. 추천 학기 순서이고, 같은 학기 안에서는 자동 배치의 순서(필수 먼저) 그대로다.
 * 조합을 계산할 수 없으면 빈 목록. prefer: 목표 과목(goalCourseCodes)
 */
export function restItems(student: Student, roadmap: Roadmap, cur: Curriculum, opts: { prefer?: readonly string[]; labels?: AutoLabels } = {}): RestItem[] {
  const basis = autoBases(student, roadmap, cur, null)[0];
  const first = basis.student.completedTerms + 1;
  const ahead = roadmap.terms.filter((t) => t.term >= first);
  const fixed = ahead.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' && !i.retake ? [{ term: t.term, code: i.code, area: i.area }] : [])));
  // 직접 입력한 학점(K-MOOC 등)은 학기 한도 밖이라도 채우는 자리는 같다
  const fixedSlots = ahead.flatMap((t) =>
    t.items.flatMap((i) => {
      if (i.kind === 'credits') return [{ term: t.term, area: i.area, credits: i.credits, ...(i.category ? { category: i.category } : {}), ...(i.liberalArea ? { liberalArea: i.liberalArea } : {}) }];
      const area = i.kind === 'custom' && i.status !== 'dropped' ? customArea(i) : null;
      return area && i.kind === 'custom' ? [{ term: t.term, area, credits: i.credits }] : [];
    }),
  );
  const planWith = (closed: number[]) =>
    pickPlan(autoPlanFor(student, roadmap, basis, cur, { fixed, fixedSlots, closed, ...(opts.labels ? { labels: opts.labels } : {}), ...(opts.prefer && opts.prefer.length > 0 ? { prefer: [...opts.prefer] } : {}) })).plan;
  // 이미 거의 다 채운 학기에는 더 넣지 않는다(1학년 1학기에 2학년 과목이 끼지 않게). 그러면 졸업이 늦어지거나 못 넣는 것이 생길 때만 연다
  const open = planWith([]);
  const full = ahead.filter((t) => t.items.reduce((n, i) => n + capCredits(i, cur), 0) >= fullAt(t.term)).map((t) => t.term);
  const shut = full.length > 0 ? planWith(full) : open;
  const plan = shut.verdict.graduation.term <= open.verdict.graduation.term && shut.unmet.length <= open.unmet.length ? shut : open;
  if (plan.combinationError) return [];
  const placed = new Set(roadmap.terms.flatMap((t) => t.items.flatMap((i) => (i.kind === 'course' && i.status !== 'dropped' ? [i.code] : []))));
  return plan.terms.flatMap((t) =>
    t.items.flatMap((i): RestItem[] => {
      if (i.source !== 'regular' || i.fixed || (i.code && placed.has(i.code))) return [];
      const item: RestItem['item'] = i.code
        ? { kind: 'course', code: i.code, area: i.area, status: 'planned' }
        : { kind: 'credits', area: i.area, credits: i.credits, ...(i.category ? { category: i.category } : {}), ...(i.liberalArea ? { liberalArea: i.liberalArea } : {}) };
      return [{ term: t.term, item, category: i.category, credits: i.credits }];
    }),
  );
}

/** 고른 것을 추천 학기에 넣은 새 로드맵(이미 있는 것은 그대로) */
export function addRest(roadmap: Roadmap, items: readonly RestItem[]): Roadmap {
  const terms = new Map<number, PlanTerm>(roadmap.terms.map((t) => [t.term, { ...t, items: [...t.items] }]));
  for (const r of items) {
    const t = terms.get(r.term) ?? { term: r.term, items: [] };
    // 교과는 비교과 · 활동 앞에 둔다(보드의 순서와 같게)
    const at = t.items.findIndex((i) => i.kind === 'activity' || i.kind === 'program' || i.kind === 'external');
    if (at < 0) t.items.push(r.item);
    else t.items.splice(at, 0, r.item);
    terms.set(r.term, t);
  }
  return { ...roadmap, chosen: true, terms: [...terms.values()].sort((a, b) => a.term - b.term) };
}
