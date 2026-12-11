// 계절학기(AF-5): 8학기 이내만 수강, 한 계절 최대 6학점(타대학 학점교류 포함, check.ts over-seasonal-cap), 졸업 시기를 얼마나 당기는지.
// 원문: 학교 계절학기 안내(hansung/6224, 2026.01.23 수정) → src/data/rules/seasonal.json.
import type { Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { NO_EXTRAS, planOnce, type AutoPlanOptions } from './auto-plan';

export { SEASONAL_ELIGIBLE_TERMS, SEASONAL_MAX_CREDITS, seasonalEligible } from './seasonal-rules';

export interface SeasonalPull {
  /** 계절학기 없이 자동 배치한 졸업 학기 순번 */
  baseTerm: number;
  /** 계절학기를 켜고 당긴 졸업 학기 순번 */
  term: number;
  /** 당겨지는 학기 수 */
  terms: number;
  /** 계획에 넣은 계절학기 학점 합 */
  credits: number;
  /** 당긴 졸업의 학위수여 연월 */
  degree: { year: number; month: number };
  /** 계절학기를 넣은 방학(학기 순번 뒤) */
  seasons: { afterTerm: number; season: 'summer' | 'winter'; credits: number }[];
}

/**
 * 계절학기를 넣으면 졸업이 몇 학기 당겨지는지: 계절학기 없이 자동 배치한 졸업 학기보다 1 · 2학기 앞을 목표로 계절학기만 켜고 다시 배치해,
 * 교과를 다 채우는 가장 이른 학기를 고른다(학점교류 · K-MOOC는 켜지 않는다). 당길 수 없으면 null.
 * 8학기를 넘긴 방학에는 넣지 않는다(자동 배치가 seasonalEligible을 따른다).
 */
export function seasonalPullForward(student: Student, cur: Curriculum, opts: Pick<AutoPlanOptions, 'termCredits' | 'keep' | 'fixed'> & { /** 화면이 보이는 졸업 학기(졸업 내비). 주면 이 학기에서 당긴다 */ baseTerm?: number } = {}): SeasonalPull | null {
  const { baseTerm: shown, ...planOpts } = opts;
  let baseTerm = shown;
  if (baseTerm === undefined) {
    const base = planOnce(student, cur, { ...planOpts, extras: NO_EXTRAS });
    if (base.combinationError || !base.verdict.ok) return null;
    baseTerm = base.verdict.graduation.term;
  }
  let best: SeasonalPull | null = null;
  for (const back of [1, 2]) {
    const target = baseTerm - back;
    if (target <= student.completedTerms) break;
    const plan = planOnce(student, cur, { ...planOpts, extras: { ...NO_EXTRAS, seasonal: true }, targetTerm: target });
    if (!plan.verdict.ok || plan.verdict.graduation.term >= baseTerm) break;
    const seasons = plan.seasons.filter((s) => s.credits > 0).map((s) => ({ afterTerm: s.afterTerm, season: s.season, credits: s.credits }));
    if (seasons.length === 0) break;
    best = { baseTerm, term: plan.verdict.graduation.term, terms: baseTerm - plan.verdict.graduation.term, credits: seasons.reduce((a, s) => a + s.credits, 0), degree: plan.verdict.graduation.degree, seasons };
  }
  return best;
}
