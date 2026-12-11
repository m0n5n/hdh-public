// 로드맵의 비교과 계획을 맞춤 프로그램으로 채우거나, 추천 프로그램 하나를 알맞은 학기에 넣는다.
import { selectBundle, type Curriculum } from '../curriculum/load';
import type { Student } from '../curriculum/schema';
import { evaluate } from '../engine/evaluate';
import { NORMAL_TERMS } from '../engine/graduation';
import { contextOf, gradeOf, isEligible, loadExCatalog, rankPrograms, type ExCatalog, type Recommendation } from '../extracurricular';
import { withCombination } from './check';
import { GENERIC_ACTIVITY, fillProgramPoints, pointRecognition, programIdsOf } from './draft';
import type { PlanItem, PlanTerm, Roadmap } from './schema';
import { semesterOf } from './terms';

/** 프로그램을 정하지 않은 채 계획만 해 둔 비교과 칸 */
const isGeneric = (i: PlanItem): boolean => i.kind === 'activity' && i.status === 'planned' && !i.programId && i.name === GENERIC_ACTIVITY;

const copyTerms = (terms: PlanTerm[]): PlanTerm[] => terms.map((t) => ({ ...t, items: t.items.map((i) => ({ ...i })) }));

/**
 * 졸업 기준까지 모자란 비교과포인트를 맞춤 프로그램으로 채운다.
 * fill: 지금 계획은 그대로 두고, 프로그램을 정하지 않은 칸만 프로그램으로 바꾸고 모자란 만큼 더한다.
 * replace: 앞으로 학기의 '계획함' 비교과를 모두 비우고 추천으로 다시 짠다(신청했거나 마친 것은 둔다).
 */
export function autoPlanActivities(roadmap: Roadmap, student: Student, cur: Curriculum, mode: 'fill' | 'replace', catalog: ExCatalog = loadExCatalog()): Roadmap {
  const s = withCombination(student, roadmap);
  const bundle = selectBundle(cur, s);
  const report = evaluate(cur, bundle, s);
  const first = s.completedTerms + 1;
  const terms = copyTerms(roadmap.terms).map((t) => {
    if (t.term < first) return t;
    const drop = (i: PlanItem) => (mode === 'replace' ? i.kind === 'activity' && i.status === 'planned' : isGeneric(i));
    return { ...t, items: t.items.filter((i) => !drop(i)) };
  });
  fillProgramPoints(terms, s, cur, report.extracurricular, catalog);
  return { ...roadmap, terms: terms.filter((t) => t.term < first || t.items.length > 0 || t.goal) };
}

export type AddProgramResult =
  /** carriedOut: 넣은 학기가 한도를 넘겨 다음 학기로 넘어가는 포인트(0이면 그 학기 안에서 다 인정) */
  | { ok: true; roadmap: Roadmap; term: number; carriedOut: number }
  /** already: 이미 로드맵에 있음(다시 해도 되는 프로그램이 아님). no-term: 남은 학기 가운데 열리면서 포인트가 사라지지 않는 학기가 없음 */
  | { ok: false; reason: 'unknown' | 'already' | 'no-term' };

const lostOf = (rows: { lost: number }[]) => rows.reduce((a, r) => a + r.lost, 0);

/**
 * 프로그램 하나를 그 프로그램이 열리고 학년이 맞는 가장 이른 학기에 넣는다.
 * 학기 한도(200)를 넘겨도 넘는 포인트가 이월 규정대로 다음 학기에 모두 인정되면 넣는다. 어느 학기에 넣어도 포인트가 사라지면 넣지 않는다.
 * 그 학기에 프로그램을 정하지 않은 칸이 있으면 넣은 만큼 줄인다(전체 계획 포인트가 불필요하게 늘지 않게).
 */
export function addProgramToRoadmap(roadmap: Roadmap, student: Student, cur: Curriculum, programId: string, catalog: ExCatalog = loadExCatalog()): AddProgramResult {
  const program = catalog.byId.get(programId);
  if (!program) return { ok: false, reason: 'unknown' };
  const s = withCombination(student, roadmap);
  const need = evaluate(cur, selectBundle(cur, s), s).extracurricular;
  const first = s.completedTerms + 1;
  const everywhere = roadmap.terms.filter((t) => t.term >= first).flatMap(programIdsOf);
  if (!program.repeatable && (everywhere.includes(programId) || s.completedPrograms.includes(programId))) return { ok: false, reason: 'already' };

  const last = Math.max(first, NORMAL_TERMS, ...roadmap.terms.map((t) => t.term));
  const lostBefore = lostOf(pointRecognition(roadmap.terms, first, last, need));
  for (let term = first; term <= last; term++) {
    if (!isEligible(program, semesterOf(s, term), gradeOf(term))) continue;
    if (roadmap.terms.some((t) => t.term === term && programIdsOf(t).includes(programId))) continue;

    const terms = copyTerms(roadmap.terms);
    let target = terms.find((t) => t.term === term);
    if (!target) {
      target = { term, items: [] };
      terms.push(target);
      terms.sort((a, b) => a.term - b.term);
    }
    // 정하지 않은 칸을 넣은 만큼 줄인다.
    let cut = program.points;
    target.items = target.items.flatMap((i) => {
      if (cut <= 0 || !isGeneric(i) || i.kind !== 'activity') return [i];
      const take = Math.min(cut, i.points);
      cut -= take;
      return i.points - take > 0 ? [{ ...i, points: i.points - take }] : [];
    });
    target.items.push({ kind: 'activity', name: program.name, points: program.points, programId, status: 'planned' });
    const after = pointRecognition(terms, first, last, need);
    if (lostOf(after) > lostBefore) continue;
    return { ok: true, roadmap: { ...roadmap, terms }, term, carriedOut: after.find((r) => r.term === term)?.carriedOut ?? 0 };
  }
  return { ok: false, reason: 'no-term' };
}

export interface RoadmapRecommendation extends Recommendation {
  /** 남은 학기 가운데 처음으로 참여할 수 있는 학기(열리는 학기와 학년이 맞는 학기) */
  firstTerm: number;
  /** 이 로드맵의 남은 학기에 이미 넣었는지 */
  inRoadmap: boolean;
}

/** 추천 목록 길이 */
export const RECOMMEND_LIMIT = 5;

/**
 * 이 로드맵의 조합(트랙)과 희망 직무, 부족한 역량에 맞는 비교과 프로그램.
 * 남은 학기에 참여할 수 없는 프로그램(학년이 지난 것 등)은 뺀다. 점수가 0인 프로그램은 넣지 않는다.
 * 앞에서부터 limit - 1개를 고르고, 그 안에 부족한 역량을 채우는 프로그램이 없으면 마지막 자리에 그런 프로그램을 넣는다.
 */
export function recommendForRoadmap(roadmap: Roadmap, student: Student, cur: Curriculum, limit = RECOMMEND_LIMIT, catalog: ExCatalog = loadExCatalog()): RoadmapRecommendation[] {
  const s = withCombination(student, roadmap);
  const first = s.completedTerms + 1;
  const last = Math.max(first, NORMAL_TERMS, ...roadmap.terms.map((t) => t.term));
  const planned = new Set(roadmap.terms.filter((t) => t.term >= first).flatMap(programIdsOf));
  const all = rankPrograms(catalog, contextOf(s, cur, catalog)).flatMap((r): RoadmapRecommendation[] => {
    if (r.score === 0) return [];
    for (let term = first; term <= last; term++) {
      if (isEligible(r.program, semesterOf(s, term), gradeOf(term))) return [{ ...r, firstTerm: term, inRoadmap: planned.has(r.program.id) }];
    }
    return [];
  });
  const head = all.slice(0, Math.max(0, limit - 1));
  const fillsWeak = (r: RoadmapRecommendation) => r.reasons.some((x) => x.kind === 'competency');
  const rest = all.slice(head.length);
  const tail = head.some(fillsWeak) ? rest[0] : (rest.find(fillsWeak) ?? rest[0]);
  return tail ? [...head, tail] : head;
}
